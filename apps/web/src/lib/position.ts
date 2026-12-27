/**
 * The reader's position as the browser keeps it: one cookie, on this
 * device only, never in an address (a shared link carries nothing).
 * Safe to import from client and server code alike.
 */
export const PROGRESS_COOKIE = 'web_progress';
export const LOCALE_COOKIE = 'web_locale';

const YEAR = 60 * 60 * 24 * 365;

export type Axis = 'manga' | 'anime';

export type Position = {
  readonly manga: number | null;
  readonly anime: number | null;
};

/** The cookie's value: JSON, URI-encoded, as `parseProgressCookie` reads it. */
export function serializePosition(position: Position): string {
  return encodeURIComponent(JSON.stringify({ manga: position.manga, anime: position.anime }));
}

// The three writes go through `document.cookie`: the Cookie Store API is
// still missing from Safari before 18.4 and Firefox before 140.
export function writePosition(position: Position): void {
  // oxlint-disable-next-line unicorn/no-document-cookie
  document.cookie = `${PROGRESS_COOKIE}=${
    serializePosition(position)
  }; path=/; max-age=${YEAR}; samesite=lax`;
}

export function clearPosition(): void {
  // oxlint-disable-next-line unicorn/no-document-cookie
  document.cookie = `${PROGRESS_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

export function writeLocale(locale: 'en' | 'fr'): void {
  // oxlint-disable-next-line unicorn/no-document-cookie
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${YEAR}; samesite=lax`;
}

/**
 * A whole number between 1 and the corpus' last one, or null. The sheet
 * accepts what a person types (« 1043 », « ch. 1043 ») and refuses the
 * rest rather than guessing.
 */
export function parseOrdinal(input: string, max: number | null): number | null {
  const digits = /(\d{1,5})/.exec(input)?.[1];
  if (digits === undefined) return null;
  const n = Number(digits);
  if (n < 1) return null;
  return max !== null && n > max ? max : n;
}

/** The axis the header names: the manga when both are set. */
export function leadingAxis(position: Position): Axis | null {
  if (position.manga !== null) return 'manga';
  if (position.anime !== null) return 'anime';
  return null;
}
