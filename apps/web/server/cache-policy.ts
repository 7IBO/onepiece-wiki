/**
 * Which document responses the CDN may share (ADR-135): the home page
 * requested with no Cookie header at all. That render is the protected
 * state (release titles withheld), the same for every visitor with one
 * Accept-Language. Vercel neither caches a response that varies on
 * Cookie nor puts cookies in its key, so a reader with cookies can get
 * this copy: `src/lib/chrome-sync.ts` reloads the data in the browser.
 *
 * Entity pages stay out: without a cookie they are unfiltered, and the
 * shared copy would reach a protected reader. Vercel drops the copy
 * with each deployment, and the content only changes at build time.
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

/** Keeps the French and English renders apart. Never `Cookie`: Vercel
 *  refuses to cache a response that varies on it. */
export const SHARED_VARY = 'Accept-Language';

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
    ? { 'Cache-Control': PRIVATE_CACHE_CONTROL }
    : { 'Cache-Control': SHARED_CACHE_CONTROL, Vary: SHARED_VARY };
}
