/**
 * The relay of browser errors (docs/MONITORING.md): the browser holds no
 * token, so this checks the report's shape, size and origin, and sends
 * it on to the console under the server's own, ten a minute at most. It
 * always answers 204: a reporter learns nothing from the answer.
 */
import {
  clientErrorAsError,
  clientErrorSchema,
  PerMinuteBudget,
  rememberOidcToken,
  reportInBackground,
} from '@onepiece-wiki/console-errors';

const MAX_BODY_BYTES = 24_000;
/** Client reports a minute per server copy, far under the console's 60. */
const budget = new PerMinuteBudget(10);

function done(): Response {
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}

/** Only this site's own pages report: another origin's post is dropped. */
function sameOrigin(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site !== null) return site === 'same-origin';
  const origin = request.headers.get('origin');
  return origin !== null && origin === new URL(request.url).origin;
}

export async function POST(request: Request): Promise<Response> {
  rememberOidcToken(request.headers);
  if (!sameOrigin(request)) return done();
  if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) return done();
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (!Number.isFinite(declared) || declared > MAX_BODY_BYTES) return done();
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return done();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return done();
  }
  const parsed = clientErrorSchema.safeParse(body);
  if (!parsed.success || !budget.take(Date.now())) return done();
  reportInBackground(clientErrorAsError(parsed.data), {
    source: 'client',
    route: parsed.data.route,
    method: 'GET',
    routeType: 'render',
  });
  return done();
}
