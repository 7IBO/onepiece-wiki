/**
 * Start instance: every server error of the public site goes to the
 * console of Thibault's apps (/docs/MONITORING.md). Two layers, because
 * the router turns a server function's error into an error page without
 * rethrowing it: the function middleware sees each server function that
 * throws (during SSR and on client navigation), the request middleware
 * what escapes a whole request. An error reported by the first is not
 * sent again by the second. A server function that fails under a page
 * is also caught by the router's boundary in the browser and sent once
 * more as a client error: two entries for one failure, kept on purpose
 * since the second says which page the reader saw break. Sends leave
 * after the answer, and the first request of each day also sends the
 * console a sign of life.
 */
import { keepAlive, reportInBackground } from '@onepiece-wiki/console-errors';
import { isNotFound, isRedirect } from '@tanstack/react-router';
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';

/** A thrown redirect or not-found is routing, not a failure. */
function isFailure(error: unknown): boolean {
  return !isRedirect(error) && !isNotFound(error);
}

const requestErrors = createMiddleware().server(
  async ({ next, request, pathname, handlerType }) => {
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
  requestMiddleware: [sameOrigin, requestErrors],
  functionMiddleware: [functionErrors],
}));
