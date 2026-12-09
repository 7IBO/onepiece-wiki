/**
 * Start instance: every server error of the public site goes to the
 * console of Thibault's apps (/docs/MONITORING.md). Two layers, because
 * the router turns a server function's error into an error page without
 * rethrowing it: the function middleware sees each server function that
 * throws (during SSR and on client navigation), the request middleware
 * what escapes a whole request. An error reported by the first is not
 * sent again by the second.
 */
import { reportToConsole } from '@onepiece-wiki/console-errors';
import { isNotFound, isRedirect } from '@tanstack/react-router';
import { createMiddleware, createStart } from '@tanstack/react-start';

/** A thrown redirect or not-found is routing, not a failure. */
function isFailure(error: unknown): boolean {
  return !isRedirect(error) && !isNotFound(error);
}

const requestErrors = createMiddleware().server(
  async ({ next, request, pathname, handlerType }) => {
    try {
      return await next();
    } catch (error) {
      if (isFailure(error)) {
        await reportToConsole(error, {
          source: 'server',
          route: pathname,
          method: request.method,
          routeType: handlerType === 'serverFn' ? 'server-fn' : 'page',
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
        await reportToConsole(error, {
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

export const startInstance = createStart(() => ({
  requestMiddleware: [requestErrors],
  functionMiddleware: [functionErrors],
}));
