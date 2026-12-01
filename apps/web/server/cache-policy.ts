/**
 * Which document responses the CDN may share (THI-2361, ADR-134).
 *
 * The public app renders every page from cookies: `web_locale`, the
 * spoiler cursor `web_progress`, the banner flag `web_progress_seen`.
 * A page rendered from a cookie cannot sit in a shared cache, so every
 * visit used to render on the server (`public, max-age=0`, MISS).
 *
 * The home page is the one exception that is safe to share. A visitor
 * who carries NO cookie gets the home page's protected state: the
 * reading card asks for a position and every release title is
 * withheld (`routes/index.tsx`, « Two states »). That response depends
 * on nothing but the `Accept-Language` header, so the CDN may keep one
 * copy per language header and serve it to every first-time visitor.
 *
 * Why only the home page: on an entity page, « no cookie » means « no
 * filtering » (`progress.ts`). A shared copy of that page would be the
 * unfiltered one, and a CDN that mis-keyed it would hand it to a reader
 * who asked to be protected. On the home page the same mistake would
 * show that reader the protected state: titles withheld, only the
 * corpus totals any new visitor sees. Still a bug, which is why the
 * `Vary` keying is checked on a preview deployment before production
 * (curl with and without a cookie, `docs/WEB_APP.md` § Cache).
 *
 * Why « no Cookie header at all » rather than « none of our three
 * cookies »: a cookie added later can never leak into a shared copy by
 * being forgotten here.
 *
 * The CDN copy lives until the next deployment (Vercel drops a
 * deployment's cache with it) or a day, whichever comes first: the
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
