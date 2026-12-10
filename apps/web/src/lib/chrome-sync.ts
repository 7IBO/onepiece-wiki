/**
 * Whether the page in front of the reader was rendered for someone
 * else (ADR-135). The CDN shares the home page rendered without any
 * cookie, and its cache key ignores cookies, so a reader who has set a
 * language or a position can receive that copy. The browser then
 * compares what the page was rendered with to what its own cookies
 * say, and reloads the route data when they differ.
 *
 * Only what a cookie decides is compared. Without a language cookie
 * the server reads Accept-Language and the browser `navigator`, which
 * can disagree; comparing them would reload pages that are right.
 */
import { parseProgressCookie } from '../../server/progress';
import type { ProgressCursor } from '../api';

/** What the page was rendered with, as the root loader returned it. */
export type RenderedChrome = {
  readonly locale: string;
  readonly progress: ProgressCursor;
  readonly progressUnset: boolean;
  readonly bannerDismissed: boolean;
};

/** The three cookies as the browser holds them, absent when unset. */
export type ChromeCookies = {
  readonly locale: string | undefined;
  readonly progress: string | undefined;
  readonly banner: string | undefined;
};

export function renderedForAnotherReader(
  rendered: RenderedChrome,
  cookies: ChromeCookies,
): boolean {
  const locale = cookies.locale;
  if ((locale === 'en' || locale === 'fr') && locale !== rendered.locale) return true;
  const progressUnset = cookies.progress === undefined || cookies.progress === '';
  if (progressUnset !== rendered.progressUnset) return true;
  const progress = parseProgressCookie(cookies.progress);
  if (progress.manga !== rendered.progress.manga) return true;
  if (progress.anime !== rendered.progress.anime) return true;
  return (cookies.banner === '1') !== rendered.bannerDismissed;
}

let resynced = false;

/**
 * Reloads the route data once per page load, however many parts of
 * the page ask for it: the root (other cookies) and the home page
 * (counts withheld) can both find the shared copy wrong, and the home
 * page can mount again while the reload runs. Only the first render
 * after hydration can be a shared copy; every later one is the
 * browser's own.
 */
export function resyncOnce(invalidate: () => Promise<void>): void {
  if (resynced) return;
  resynced = true;
  void invalidate();
}
