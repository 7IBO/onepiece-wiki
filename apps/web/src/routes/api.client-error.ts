/**
 * `POST /api/client-error`: the browser's relay to the console. A browser
 * holds no token, so it posts here; the body is checked against
 * `clientErrorSchema` (size-capped, no extra field), scrubbed, and sent on
 * under the site's token with the once-a-minute rule. Always 204, so the
 * relay tells a caller nothing; a body over 24 KB is not read. Only the
 * site's own pages may post (`sameOrigin` in `src/start.ts`), as JSON, and
 * ten reports a minute pass per server copy.
 */
import {
  clientErrorAsError,
  clientErrorSchema,
  PerMinuteBudget,
  reportToConsole,
} from '@onepiece-wiki/console-errors';
import { createFileRoute } from '@tanstack/react-router';

const MAX_BODY_BYTES = 24_000;
/** Client reports a minute per server copy, far under the console's 60. */
const budget = new PerMinuteBudget(10);

function done(): Response {
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}

export const Route = createFileRoute('/api/client-error')({
  server: {
    handlers: {
      POST: async ({ request }): Promise<Response> => {
        if (!(request.headers.get('content-type') ?? '').startsWith('application/json')) {
          return done();
        }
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
        await reportToConsole(clientErrorAsError(parsed.data), {
          source: 'client',
          route: parsed.data.route,
          method: 'GET',
          routeType: 'render',
        });
        return done();
      },
    },
  },
});
