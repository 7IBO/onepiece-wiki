/**
 * Which document responses the CDN may share (ADR-135). Every page
 * renders from cookies, so none could be shared.
 * The one exception is the home page requested with no Cookie header at
 * all: that is the protected state (release titles withheld), the same
 * for every visitor with the same Accept-Language.
 *
 * Entity pages stay out: without a cookie they are unfiltered, and a
 * mis-keyed CDN would hand that copy to a protected reader. « No Cookie
 * header » rather than « none of our cookies », so a cookie added later
 * cannot slip in. Vercel drops the copy with each deployment, and the
 * content only changes at build time.
 */

export type DocumentRequest = {
  readonly method: string;
  readonly pathname: string;
  readonly hasCookie: boolean;
  readonly status: number;
};

/** Paths whose cookie-less render is safe to share (see above). */
const SHAREABLE_PATHS: ReadonlySet<string> = new Set(['/']);

/** Shared by the CDN, never by the browser (`max-age=0`). */
export const SHARED_CACHE_CONTROL =
  'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800';

/** A response rendered from the visitor's cookies. */
export const PRIVATE_CACHE_CONTROL = 'private, no-cache';

/**
 * `Cookie` keys the shared copy to the request that has none;
 * `Accept-Language` keeps the French and English renders apart.
 */
export const SHARED_VARY = 'Cookie, Accept-Language';

/**
 * The cache headers a document response must carry, or null when this
 * policy has nothing to say (another path, a non-GET, an error).
 */
export function documentCacheHeaders(
  request: DocumentRequest,
): Readonly<Record<string, string>> | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!SHAREABLE_PATHS.has(request.pathname)) return null;
  if (request.status !== 200) return null;
  return request.hasCookie
    ? { 'Cache-Control': PRIVATE_CACHE_CONTROL, Vary: SHARED_VARY }
    : { 'Cache-Control': SHARED_CACHE_CONTROL, Vary: SHARED_VARY };
}
