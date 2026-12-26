/**
 * Start instance. It stamps the cache headers of document responses
 * (`server/cache-policy.ts`) and sends every server error of the site to
 * the console (/docs/MONITORING.md). Two error layers, because the router
 * turns a server function's error into an error page without rethrowing
 * it: the function middleware sees each server function that throws, the
 * request middleware what escapes a whole request; an error is sent once.
 * A server function failing under a page is also sent by the browser's
 * boundary, on purpose: it says which page the reader saw break. Sends
 * leave after the answer; the first request of each day is a sign of life.
 */
import { keepAlive, rememberOidcToken, reportInBackground } from '@onepiece-wiki/console-errors';
import { isNotFound, isRedirect } from '@tanstack/react-router';
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { documentCacheHeaders } from '../server/cache-policy';

/** A thrown redirect or not-found is routing, not a failure. */
function isFailure(error: unknown): boolean {
  return !isRedirect(error) && !isNotFound(error);
}

const requestErrors = createMiddleware().server(
  async ({ next, request, pathname, handlerType }) => {
    rememberOidcToken(request.headers);
    keepAlive();
    try {
      return await next();
    } catch (error) {
      if (isFailure(error)) {
        reportInBackground(error, {
          source: 'server',
          route: pathname,
          method: request.method,
          routeType: handlerType === 'serverFn' ? 'server-fn' : 'request',
        });
      }
      throw error;
    }
  },
);

const documentCache = createMiddleware({ type: 'request' }).server(
  async ({ request, pathname, handlerType, next }) => {
    const result = await next();
    if (handlerType !== 'router') return result;
    const headers = documentCacheHeaders({
      method: request.method,
      pathname,
      hasCookie: (request.headers.get('cookie') ?? '').trim() !== '',
      status: result.response.status,
    });
    if (headers === null) return result;
    for (const [name, value] of Object.entries(headers)) {
      result.response.headers.set(name, value);
    }
    return result;
  },
);

const functionErrors = createMiddleware({ type: 'function' }).server(
  async ({ next, serverFnMeta }) => {
    try {
      return await next();
    } catch (error) {
      if (isFailure(error)) {
        reportInBackground(error, {
          source: 'server',
          route: serverFnMeta.name,
          method: 'GET',
          routeType: 'server-fn',
        });
      }
      throw error;
    }
  },
);

/**
 * A start instance replaces Start's default request middleware, which
 * checks the origin of server function calls; it is put back here, and
 * extended to the browser's error relay so another site cannot post to it.
 */
const sameOrigin = createCsrfMiddleware({
  filter: ({ handlerType, pathname }) =>
    handlerType === 'serverFn' || pathname === '/api/client-error',
});

export const startInstance = createStart(() => ({
  requestMiddleware: [sameOrigin, requestErrors, documentCache],
  functionMiddleware: [functionErrors],
}));
