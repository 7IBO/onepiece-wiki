/**
 * Approving or rejecting a pull request that may carry staged images
 * (`docs/IMAGES.md`, « Promotion »; ADR-146). An approval copies them to
 * the public folder and rewrites their addresses on the branch; that is a
 * new commit, so a second approval merges once its checks pass.
 *
 * Nothing here deletes a file. The keys come from text anyone can write in
 * a public pull request: one naming another's image would erase the only
 * copy of it.
 */
// AWS SDK is loaded lazily — see r2.ts for the rationale. Promote
// + reject endpoints are admin-only and rare, so paying the import
// cost on first invocation is the right tradeoff.
import type { S3Client } from '@aws-sdk/client-s3';

type AdminSdk = {
  S3Client: typeof import('@aws-sdk/client-s3').S3Client;
  CopyObjectCommand: typeof import('@aws-sdk/client-s3').CopyObjectCommand;
};
let adminSdkCache: AdminSdk | null = null;
async function loadAdminSdk(): Promise<AdminSdk> {
  if (adminSdkCache !== null) return adminSdkCache;
  const s3 = await import('@aws-sdk/client-s3');
  adminSdkCache = {
    S3Client: s3.S3Client,
    CopyObjectCommand: s3.CopyObjectCommand,
  };
  return adminSdkCache;
}
import {
  closePullRequest,
  getFile,
  getPullRequest,
  type GitHubAppConfig,
  mergePullRequest,
  type Octokit,
  writeFile,
} from '@onepiece-wiki/github-client';
import { publicKeyFor, type R2Config } from './r2.ts';

async function r2Client(cfg: R2Config): Promise<S3Client> {
  const sdk = await loadAdminSdk();
  return new sdk.S3Client({
    region: 'auto',
    endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
}

/** GitHub gives a path from the root of the repository, with no leading slash. */
export function isImageEntityPath(path: string): boolean {
  return /^data\/universes\/[^/]+\/entities\/image\/[^/]+\.json$/.test(path);
}

/** Every staged address of a file, up to the end of its JSON string. */
const STAGING_RE = /staging:\/\/([^"\\\s]*)/g;
/** What `buildObjectKey` makes: one folder, one name, one extension. */
const STAGED_KEY_RE = /^pending\/[a-z0-9-]+\.[a-z0-9]+$/;

/** The staged keys a file names. One the upload never makes stops the approval. */
export function stagedKeysOf(content: string): readonly string[] {
  return [...content.matchAll(STAGING_RE)].map(([, key = '']) => {
    if (!STAGED_KEY_RE.test(key)) throw new Error(`Not a staged image key: "${key}".`);
    return key;
  });
}

export type PromoteOutcome = {
  readonly prNumber: number;
  /** Null when the images were promoted and the PR waits for its checks. */
  readonly mergedSha: string | null;
  readonly promoted: readonly { stagingKey: string; publicKey: string; }[];
  readonly rewrittenPaths: readonly string[];
};

/**
 * End-to-end "approve a PR carrying staged images" operation.
 *
 * Throws on any failure that would leave the PR in a broken state
 * (failed copy, failed rewrite); approving again starts over safely.
 */
export async function promoteAndMergePR(args: {
  octokit: Octokit;
  cfg: GitHubAppConfig;
  r2: R2Config;
  prNumber: number;
  /** GitHub login of the admin who approved — used in the rewrite
   *  commit message + Co-authored-by trailer. */
  approverLogin: string;
}): Promise<PromoteOutcome> {
  const pr = await getPullRequest(args.octokit, args.cfg, args.prNumber);
  if (pr.state !== 'open') {
    throw new Error(`PR #${args.prNumber} is not open (state=${pr.state}).`);
  }
  if (pr.merged) {
    throw new Error(`PR #${args.prNumber} is already merged.`);
  }

  if (pr.fromFork) {
    throw new Error(`PR #${args.prNumber} comes from a fork: merge it on GitHub.`);
  }

  // Only image entity files can carry staging URLs by convention;
  // narrow the scan to those so we don't pay for every changed
  // JSON file in a large PR.
  const imageFiles = pr.files.filter((f) =>
    isImageEntityPath(f.path)
    && (f.status === 'added' || f.status === 'modified')
  );

  // Pull the latest content of each image file from the head branch.
  // (PRs in flux: don't trust the snapshot at PR-open time.)
  const fileContents = new Map<string, { content: string; sha: string; }>();
  for (const f of imageFiles) {
    // eslint-disable-next-line no-await-in-loop
    const fetched = await getFile(args.octokit, args.cfg, f.path, pr.headBranch);
    if (fetched === null) continue;
    fileContents.set(f.path, { content: fetched.content, sha: fetched.sha });
  }

  // Collect every distinct staging key referenced across these
  // files. A single key may appear in multiple files (image reused
  // across entities — but image entities each have their own URL,
  // so in practice this is one-key-per-file; the de-duplication is
  // defensive).
  const stagingKeys = new Set<string>();
  for (const { content } of fileContents.values()) {
    for (const key of stagedKeysOf(content)) stagingKeys.add(key);
  }

  // Copy pending/* → images/* on R2 BEFORE rewriting the JSON. If
  // any copy fails we throw and the rewrites + merge don't happen.
  const sdk = await loadAdminSdk();
  const s3 = await r2Client(args.r2);
  const promoted: { stagingKey: string; publicKey: string; }[] = [];
  for (const stagingKey of stagingKeys) {
    const publicKey = publicKeyFor(stagingKey);
    if (publicKey === stagingKey) continue; // not under pending/
    // eslint-disable-next-line no-await-in-loop
    await s3.send(
      new sdk.CopyObjectCommand({
        Bucket: args.r2.bucket,
        CopySource: `${args.r2.bucket}/${stagingKey}`,
        Key: publicKey,
      }),
    );
    promoted.push({ stagingKey, publicKey });
  }

  // Compute + push the URL rewrites. One commit on the PR head
  // branch per touched file (createOrUpdateFileContents constraints).
  const rewrittenPaths: string[] = [];
  for (const [path, file] of fileContents) {
    let rewritten = file.content;
    for (const { stagingKey, publicKey } of promoted) {
      const from = `staging://${stagingKey}`;
      const to = `${args.r2.publicBaseUrl}/${publicKey}`;
      if (rewritten.includes(from)) {
        rewritten = rewritten.split(from).join(to);
      }
    }
    if (rewritten === file.content) continue;
    // eslint-disable-next-line no-await-in-loop
    await writeFile(
      args.octokit,
      args.cfg,
      pr.headBranch,
      path,
      rewritten,
      file.sha,
      `chore(images): promote staged uploads for PR #${args.prNumber}\n\n`
        + `Co-authored-by: ${args.approverLogin} ${args.approverLogin}@users.noreply.github.com`,
    );
    rewrittenPaths.push(path);
  }

  if (rewrittenPaths.length > 0) {
    return { prNumber: args.prNumber, mergedSha: null, promoted, rewrittenPaths };
  }

  const merge = await mergePullRequest(args.octokit, args.cfg, args.prNumber, {
    title: pr.title,
    message: `Approved by @${args.approverLogin} via dashboard admin queue.`,
    sha: pr.headSha,
  });
  if (!merge.merged) {
    throw new Error(`Merge call returned merged=false for PR #${args.prNumber}.`);
  }

  return {
    prNumber: args.prNumber,
    mergedSha: merge.sha,
    promoted,
    rewrittenPaths,
  };
}

/** Reject: close the PR. Its staged images stay private, where they are. */
export async function rejectPR(args: {
  octokit: Octokit;
  cfg: GitHubAppConfig;
  prNumber: number;
}): Promise<{ readonly closed: true; }> {
  const pr = await getPullRequest(args.octokit, args.cfg, args.prNumber);
  if (pr.state !== 'open') {
    throw new Error(`PR #${args.prNumber} is not open (state=${pr.state}).`);
  }
  await closePullRequest(args.octokit, args.cfg, args.prNumber);
  return { closed: true };
}
