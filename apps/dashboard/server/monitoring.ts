/**
 * The dashboard's side of monitoring (/docs/MONITORING.md): the health
 * route a Better Stack probe reads, the admin's console test, and the
 * report of an API error to the console. Kept out of `server.ts`, which
 * is past its size.
 */
import {
  keepAlive,
  rememberOidcToken,
  reportInBackground,
  reportToConsole,
} from '@onepiece-wiki/console-errors';

type MonitoringContext = {
  /** The GitHub App config, null when it did not load: then no contribution can be saved. */
  readonly config: unknown;
  readonly session: unknown;
  readonly isAdminSession: () => boolean;
};

function reply(value: unknown, status: number): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** Answers `/api/health` and `/api/admin/console-test`; null for any other route. */
export async function monitoringResponse(
  req: Request,
  path: string,
  ctx: MonitoringContext,
): Promise<Response | null> {
  rememberOidcToken(req.headers);
  keepAlive();
  if (req.method === 'GET' && path === '/api/health') {
    const ok = ctx.config !== null;
    return reply({ ok }, ok ? 200 : 503);
  }
  if (req.method === 'POST' && path === '/api/admin/console-test') {
    if (ctx.session === null) return reply({ error: 'Sign in first.' }, 401);
    if (!ctx.isAdminSession()) return reply({ error: 'Admin only.' }, 403);
    // A second try within the minute is held back by the once-a-minute rule.
    const sent = await reportToConsole(new Error('Console test error from the dashboard'), {
      source: 'server',
      route: path,
      method: req.method,
      routeType: 'api',
    });
    return reply({ sent }, 200);
  }
  return null;
}

export function reportApiError(err: unknown, path: string, method: string): void {
  reportInBackground(err, { source: 'server', route: path, method, routeType: 'api' });
}
