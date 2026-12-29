/**
 * The daily Fandom sync, seen from the dashboard (/docs/JOBS.md): the
 * route a Vercel Schedule calls, which starts the `data-sync` workflow
 * as the GitHub App, and the health route that says when it is late.
 * The sync itself runs on GitHub: it takes minutes and pushes a branch.
 */
import { type GitHubAppConfig, installationClient } from '@onepiece-wiki/github-client';
import { createHash, timingSafeEqual } from 'node:crypto';

const WORKFLOW = 'data-sync.yml';
const HOUR = 3_600_000;
/** Vercel may deliver a run twice: under this age, the last one counts. */
const RECENT = 2 * HOUR;
/** A day, the hour a run may take, the two above and an hour of margin. */
const LATE = 28 * HOUR;
/** Nobody may spend the App's GitHub quota here, least of all once GitHub refuses. */
const HEALTH_CACHE = 5 * 60_000;

export type SyncRun = {
  /** Null while it waits or runs. */
  readonly conclusion: string | null;
  readonly startedAt: number;
};

export type SyncWorkflow = {
  /** The last runs, newest first. */
  readonly runs: () => Promise<readonly SyncRun[]>;
  readonly start: () => Promise<void>;
};

type Context = {
  readonly secret: string | undefined;
  readonly workflow: SyncWorkflow | null;
  readonly now: number;
  /** Tells the maintainer: a failed run on GitHub alerts nobody. */
  readonly report: (error: Error) => void;
};

type Health = 'on time' | 'late' | 'unknown';
let health: { readonly at: number; readonly state: Promise<Health>; } | null = null;

function reply(value: unknown, status: number): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** Hashed first, so that the comparison says nothing of the length. */
function sameSecret(given: string, secret: string): boolean {
  const digest = (text: string): Buffer => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(given), digest(secret));
}

async function readHealth(workflow: SyncWorkflow, now: number): Promise<Health> {
  try {
    const good = (await workflow.runs()).filter((r) => r.conclusion === 'success');
    return good.some((r) => now - r.startedAt < LATE) ? 'on time' : 'late';
  } catch {
    return 'unknown';
  }
}

/** Answers `/api/cron/sync` and `/api/health/jobs`; null for any other route. */
export async function cronSyncResponse(
  req: Request,
  path: string,
  { secret, workflow, now, report }: Context,
): Promise<Response | null> {
  if (req.method !== 'GET') return null;
  if (path === '/api/health/jobs') {
    // Without its secret the schedule starts nothing: off is not late.
    if (secret === undefined || workflow === null) return reply({ ok: true, sync: 'off' }, 200);
    if (health === null || now - health.at > HEALTH_CACHE) {
      health = { at: now, state: readHealth(workflow, now) };
    }
    const sync = await health.state;
    return reply({ ok: sync === 'on time', sync }, sync === 'on time' ? 200 : 503);
  }
  if (path !== '/api/cron/sync') return null;
  if (
    secret === undefined || !sameSecret(req.headers.get('authorization') ?? '', `Bearer ${secret}`)
  ) {
    return reply({ error: 'Unauthorized.' }, 401);
  }
  if (workflow === null) return reply({ error: 'The GitHub App is not configured.' }, 503);
  const runs = await workflow.runs();
  if (runs.some((r) => r.conclusion === null)) {
    return reply({ started: false, reason: 'a run is under way' }, 200);
  }
  if (runs.some((r) => r.conclusion === 'success' && now - r.startedAt < RECENT)) {
    return reply({ started: false, reason: 'a run just ended' }, 200);
  }
  const last = runs[0]?.conclusion ?? 'success';
  if (last !== 'success') report(new Error(`The last data-sync run on GitHub ended in: ${last}`));
  await workflow.start();
  return reply({ started: true }, 202);
}

/** The workflow on the data repository, or null without the App. */
export function syncWorkflow(config: GitHubAppConfig | null): SyncWorkflow | null {
  if (config === null) return null;
  const target = { ...config.dataRepo, workflow_id: WORKFLOW };
  return {
    runs: async () => {
      const client = await installationClient(config);
      const { data } = await client.actions.listWorkflowRuns({ ...target, per_page: 10 });
      return data.workflow_runs.map((run) => ({
        conclusion: run.status === 'completed' ? run.conclusion ?? 'unknown' : null,
        startedAt: Date.parse(run.created_at),
      }));
    },
    start: async () => {
      const client = await installationClient(config);
      await client.actions.createWorkflowDispatch({ ...target, ref: 'main' });
    },
  };
}
