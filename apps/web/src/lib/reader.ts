/**
 * Who is reading, read once per request on the server: the language
 * (cookie, else the browser's Accept-Language) and the position cookie
 * that gates every fact. `cache` shares one reading between the layout
 * and the page of the same request.
 */
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { type AdaptationRow, listAdaptations, maxOrdinal } from '../../server/db';
import {
  cursorActive,
  gateCursor,
  parseProgressCookie,
  type ProgressCursor,
} from '../../server/progress';
import type { Locale } from './chrome';
import { LOCALE_COOKIE, PROGRESS_COOKIE } from './position';

export type Reader = {
  readonly locale: Locale;
  /** The position as the reader gave it: what the header and the home say. */
  readonly cursor: ProgressCursor;
  /** The position facts are gated by: an episode alone also reaches the chapters it adapts. */
  readonly gate: ProgressCursor;
  /** True once the reader has said where they are, on either axis. */
  readonly positioned: boolean;
  /** The last chapter and episode the corpus holds: « Je suis à jour » sets both. */
  readonly extent: ProgressCursor;
};

export function localeFrom(cookie: string | undefined, acceptLanguage: string): Locale {
  if (cookie === 'en' || cookie === 'fr') return cookie;
  const accepted = acceptLanguage.toLowerCase();
  return accepted.startsWith('fr') || accepted.includes(',fr') ? 'fr' : 'en';
}

// The base is rebuilt at each deploy, never at runtime: read once.
let adaptations: readonly AdaptationRow[] | null = null;

/** The cursor facts are gated by, for a position given on either axis. */
export function gateFor(cursor: ProgressCursor): ProgressCursor {
  adaptations ??= listAdaptations();
  return gateCursor(cursor, adaptations);
}

export const readReader = cache(async (): Promise<Reader> => {
  const jar = await cookies();
  const head = await headers();
  const cursor = parseProgressCookie(jar.get(PROGRESS_COOKIE)?.value);
  return {
    locale: localeFrom(jar.get(LOCALE_COOKIE)?.value, head.get('accept-language') ?? ''),
    cursor,
    gate: gateFor(cursor),
    positioned: cursorActive(cursor),
    extent: { manga: maxOrdinal('manga-chapter'), anime: maxOrdinal('anime-episode') },
  };
});
