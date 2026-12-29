import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cronSyncResponse, type SyncRun, type SyncWorkflow } from '../cron-sync.ts';
import { handleApiRequest } from '../server.ts';

const ROOT = join(import.meta.dir, '../../../..');
const SECRET = 'a-secret-for-the-tests';
const HOUR = 3_600_000;
const NOW = Date.parse('2026-12-30T05:23:00Z');

function fake(runs: readonly SyncRun[]): SyncWorkflow & { started: number; read: number; } {
  const workflow = {
    started: 0,
    read: 0,
    runs: () => {
      workflow.read += 1;
      return Promise.resolve(runs);
    },
    start: () => {
      workflow.started += 1;
      return Promise.resolve();
    },
  };
  return workflow;
}

const ran = (hoursAgo: number, conclusion: string | null = 'success'): SyncRun => ({
  conclusion,
  startedAt: NOW - hoursAgo * HOUR,
});

function call(
  path: string,
  workflow: SyncWorkflow | null,
  options: { auth?: string; secret?: string | undefined; now?: number; reported?: string[]; } = {},
): Promise<Response | null> {
  const headers = { authorization: options.auth ?? `Bearer ${SECRET}` };
  const req = new Request(`https://dashboard.test${path}`, { headers });
  const secret = 'secret' in options ? options.secret : SECRET;
  return cronSyncResponse(req, path, {
    secret,
    workflow,
    now: options.now ?? NOW,
    report: (error) => options.reported?.push(error.message),
  });
}

describe('the daily sync', () => {
  test('starts the workflow', async () => {
    const workflow = fake([ran(24), ran(48, 'failure')]);
    expect((await call('/api/cron/sync', workflow))?.status).toBe(202);
    expect(workflow.started).toBe(1);
  });

  test('refuses a wrong secret, and everyone when there is none', async () => {
    const workflow = fake([]);
    expect((await call('/api/cron/sync', workflow, { auth: 'Bearer no' }))?.status).toBe(401);
    const open = { secret: undefined, auth: 'Bearer undefined' };
    expect((await call('/api/cron/sync', workflow, open))?.status).toBe(401);
    expect(workflow.started + workflow.read).toBe(0);
  });

  test('never starts two at once, nor again when Vercel calls twice', async () => {
    for (const run of [ran(0.1, null), ran(0.1)]) {
      const workflow = fake([run]);
      // eslint-disable-next-line no-await-in-loop
      expect((await call('/api/cron/sync', workflow))?.status).toBe(200);
      expect(workflow.started).toBe(0);
    }
  });

  test('tries again after a failure, and says so', async () => {
    const workflow = fake([ran(0.5, 'failure')]);
    const reported: string[] = [];
    await call('/api/cron/sync', workflow, { reported });
    expect(workflow.started).toBe(1);
    expect(reported).toEqual(['The last data-sync run on GitHub ended in: failure']);
  });

  test('is late once no run succeeded for 28 hours, read from GitHub now and then', async () => {
    const path = '/api/health/jobs';
    expect((await call(path, fake([]), { secret: undefined }))?.status).toBe(200);
    const fresh = fake([ran(1, 'failure'), ran(25)]);
    expect((await call(path, fresh))?.status).toBe(200);
    expect((await call(path, fresh, { now: NOW + 60_000 }))?.status).toBe(200);
    expect(fresh.read).toBe(1);
    const later = NOW + 4 * HOUR;
    expect((await call(path, fresh, { now: later }))?.status).toBe(503);
  });

  test('asks GitHub once in five minutes, even when it refuses', async () => {
    const at = { now: NOW + 100 * HOUR };
    let read = 0;
    const down: SyncWorkflow = {
      runs: () => {
        read += 1;
        return Promise.reject(new Error('quota'));
      },
      start: () => Promise.resolve(),
    };
    const path = '/api/health/jobs';
    const answers = await Promise.all([call(path, down, at), call(path, down, at)]);
    expect(answers.map((a) => a?.status)).toEqual([503, 503]);
    expect(read).toBe(1);
  });

  test('is a schedule of a route that answers and a workflow that exists', async () => {
    const config = JSON.parse(readFileSync(join(ROOT, 'apps/dashboard/vercel.json'), 'utf8'));
    const { path, requestMethod } = config.schedules['data-sync'];
    expect(requestMethod).toBe('GET');
    const answer = await handleApiRequest(new Request(`https://dashboard.test${path}`));
    expect(answer.status).toBe(401);
    expect(existsSync(join(ROOT, '.github/workflows/data-sync.yml'))).toBe(true);
  });
});
