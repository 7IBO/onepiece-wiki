/**
 * Approving a PR that carries a staged image: the first approval moves
 * the image, the second merges. GitHub and R2 are stand-ins that record
 * what they are asked.
 */
import type { GitHubAppConfig, Octokit } from '@onepiece-wiki/github-client';
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import type { R2Config } from '../r2.ts';

const calls: string[] = [];

let copyFails = false;

class CopyObjectCommand {
  constructor(readonly input: { readonly Key: string; readonly CopySource: string; }) {}
}
class S3Client {
  async send({ input }: CopyObjectCommand): Promise<void> {
    if (copyFails) throw new Error('NoSuchKey');
    calls.push(`copy ${input.CopySource} to ${input.Key}`);
  }
}
mock.module('@aws-sdk/client-s3', () => ({ S3Client, CopyObjectCommand }));

const { isImageEntityPath, promoteAndMergePR, rejectPR, stagedKeysOf } = await import(
  '../admin-promote.ts'
);

const PATH = 'data/universes/one-piece/entities/image/robin.json';
const STAGED = '{"url":"staging://pending/robin-1a2b.webp"}';
const cfg = { dataRepo: { owner: 'o', repo: 'r' } } as GitHubAppConfig;
const r2: R2Config = {
  accountId: 'a',
  accessKeyId: 'k',
  secretAccessKey: 's',
  bucket: 'b',
  publicBaseUrl: 'https://images.test',
  maxUploadBytes: 1,
};
let content = STAGED;
let headRepo = 'o/r';

const octokit = {
  pulls: {
    get: async () => ({
      data: {
        number: 7,
        title: 'Robin',
        body: '',
        state: 'open',
        merged: false,
        head: { ref: 'edit/robin', sha: 'h', repo: { full_name: headRepo } },
        base: { ref: 'main', repo: { full_name: 'o/r' } },
        user: { login: 'someone' },
      },
    }),
    listFiles: async () => ({ data: [{ filename: PATH, status: 'added' }] }),
    merge: async (params: { readonly sha?: string; }) => {
      calls.push(`merge ${params.sha}`);
      return { data: { merged: true, sha: 'merged' } };
    },
    update: async () => {
      calls.push('close');
      return { data: {} };
    },
  },
  repos: {
    getContent: async () => ({
      data: {
        type: 'file',
        path: PATH,
        sha: 'f',
        content: Buffer.from(content).toString('base64'),
      },
    }),
    createOrUpdateFileContents: async (params: { readonly content: string; }) => {
      content = Buffer.from(params.content, 'base64').toString('utf8');
      calls.push('commit');
      return { data: { commit: { sha: 'c' }, content: { sha: 'n' } } };
    },
  },
} as unknown as Octokit;

const args = { octokit, cfg, r2, prNumber: 7 };

beforeEach(() => {
  calls.length = 0;
  content = STAGED;
  headRepo = 'o/r';
  copyFails = false;
});

describe('a PR that carries a staged image', () => {
  test('its files are found by the path GitHub gives', () => {
    expect(isImageEntityPath(PATH)).toBe(true);
    expect(isImageEntityPath('data/universes/one-piece/entities/character/nami.json')).toBe(false);
    expect(isImageEntityPath(`docs/${PATH}`)).toBe(false);
  });

  test('the first approval moves the image and leaves the merge to the checks', async () => {
    const outcome = await promoteAndMergePR({ ...args, approverLogin: 'admin' });
    expect(outcome.mergedSha).toBeNull();
    expect(content).toBe('{"url":"https://images.test/images/robin-1a2b.webp"}');
    expect(calls).toEqual([
      'copy b/pending/robin-1a2b.webp to images/robin-1a2b.webp',
      'commit',
    ]);
  });

  test('the second approval merges, with nothing left to move', async () => {
    await promoteAndMergePR({ ...args, approverLogin: 'admin' });
    calls.length = 0;
    const outcome = await promoteAndMergePR({ ...args, approverLogin: 'admin' });
    expect(outcome.mergedSha).toBe('merged');
    expect(calls).toEqual(['merge h']);
  });

  test('a rejection closes it and deletes nothing', async () => {
    await rejectPR({ octokit, cfg, prNumber: 7 });
    expect(calls).toEqual(['close']);
  });

  test('a failed copy leaves the branch as it was', async () => {
    copyFails = true;
    await expect(promoteAndMergePR({ ...args, approverLogin: 'admin' })).rejects.toThrow();
    expect(calls).toEqual([]);
    expect(content).toBe(STAGED);
  });

  test('a key the upload never makes stops the approval', async () => {
    for (
      const key of ['pending/../images/luffy.webp', 'pending/a/b.webp', 'images/luffy.webp', '']
    ) {
      expect(() => stagedKeysOf(`{"url":"staging://${key}"}`)).toThrow();
    }
    content = '{"url":"staging://pending/../images/luffy.webp"}';
    await expect(promoteAndMergePR({ ...args, approverLogin: 'admin' })).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  test('a pull request from a fork is refused', async () => {
    headRepo = 'someone/r';
    await expect(promoteAndMergePR({ ...args, approverLogin: 'admin' })).rejects.toThrow('fork');
    expect(calls).toEqual([]);
  });
});
