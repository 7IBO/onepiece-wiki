/**
 * `POST /api/client-error`: the browser's relay to the console. A browser
 * holds no token, so it posts here; the body is checked against
 * `clientErrorSchema` (size-capped, no extra field), scrubbed, and sent on
 * under the site's token with the once-a-minute rule. Always 204, so the
 * relay tells a caller nothing; a body over 24 KB is not read.
 */
import {
  clientErrorAsError,
  clientErrorSchema,
  reportToConsole,
} from '@onepiece-wiki/console-errors';
import { createFileRoute } from '@tanstack/react-router';

const MAX_BODY_BYTES = 24_000;

function done(): Response {
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}

export const Route = createFileRoute('/api/client-error')({
  server: {
    handlers: {
      POST: async ({ request }): Promise<Response> => {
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
        if (!parsed.success) return done();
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
