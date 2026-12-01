/**
 * TanStack Start instance — one request middleware that stamps the
 * cache headers of document responses. The decision (which page, which
 * header) lives in `server/cache-policy.ts`; this file only applies it.
 *
 * Declaring an instance replaces Start's default request middleware,
 * which is the CSRF check on server functions. It is restated here,
 * with the library's own default filter, so it is not lost.
 */
import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start';
import { documentCacheHeaders } from '../server/cache-policy';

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

export const startInstance = createStart(() => ({
  requestMiddleware: [
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' }),
    documentCache,
  ],
}));
