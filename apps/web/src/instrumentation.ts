/**
 * Server errors reach the console (docs/MONITORING.md): Next calls
 * `onRequestError` for an error thrown in a page, a route handler or a
 * server action. The request's OIDC header is kept first, so the report
 * can sign itself.
 */
import type { Instrumentation } from 'next';

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // The site runs on Node alone; the guard keeps the reporter out of the edge bundle.
  if (process.env['NEXT_RUNTIME'] !== 'nodejs') return;
  const { rememberOidcToken, reportInBackground } = await import('@onepiece-wiki/console-errors');
  rememberOidcToken(
    new Headers(
      Object.entries(request.headers).flatMap(([name, value]) =>
        value === undefined
          ? []
          : (Array.isArray(value) ? value : [value]).map((one): [string, string] => [name, one])
      ),
    ),
  );
  reportInBackground(error, {
    source: 'server',
    route: context.routePath,
    method: request.method,
    routeType: context.routeType,
  });
};
