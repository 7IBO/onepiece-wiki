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
