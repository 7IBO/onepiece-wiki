'use client';
/**
 * The buttons that move the reader's position from a chapter or an
 * episode page. Only the reader's own axis moves; the other keeps what
 * they said of it. The header shows the new position at once: the
 * refresh redraws the layout, which navigation alone leaves as it was.
 */
import { useRouter } from 'next/navigation';
import { type ReactElement, useTransition } from 'react';
import { parseProgressCookie } from '../../../server/progress';
import { type Locale, t } from '../../lib/chrome';
import { type Position, PROGRESS_COOKIE, writePosition } from '../../lib/position';
import type { ReadMark, ReadNext } from '../../lib/read-mark';
import { numberedTitle } from '../../lib/refs';

/**
 * The position as the cookie holds it now, moved to `mark`: a page left
 * open in another tab, or brought back by Back, was drawn for an older
 * one, and no axis ever goes back.
 */
function moved(rendered: Position, mark: ReadMark): Position {
  const raw = document.cookie.split('; ').find((part) => part.startsWith(`${PROGRESS_COOKIE}=`));
  const now = raw === undefined
    ? rendered
    : parseProgressCookie(raw.slice(PROGRESS_COOKIE.length + 1));
  return { ...now, [mark.axis]: Math.max(now[mark.axis] ?? 0, mark.n) };
}

/** A thin line after 300 ms while the page is drawn again (REFONTE.md, « Vitesse »). */
function Pending({ on }: { readonly on: boolean; }): ReactElement | null {
  return on ? <span className='lline' aria-hidden='true' /> : null;
}

/** « J'ai lu ce chapitre », in the bar of a page the reader has not reached. */
export function ReadHereButton(
  { mark, position, locale }: {
    readonly mark: ReadMark;
    readonly position: Position;
    readonly locale: Locale;
  },
): ReactElement {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className='btn btn-1'
      type='button'
      disabled={pending}
      aria-busy={pending}
      onClick={() => {
        writePosition(moved(position, mark));
        // The bar goes once the page is drawn again: focus stays on the page's title.
        document.querySelector<HTMLElement>('h1.h1')?.focus({ preventScroll: true });
        start(() => router.refresh());
      }}
    >
      {t(locale, mark.axis === 'manga' ? 'readThisChapter' : 'readThisEpisode')}
      <Pending on={pending} />
    </button>
  );
}

/** The pager's second half on the reader's own chapter: the next one opens once they say they read it. */
export function ReadNextButton(
  { next, type, position, locale }: {
    readonly next: ReadNext;
    readonly type: string;
    readonly position: Position;
    readonly locale: Locale;
  },
): ReactElement {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      className='next'
      type='button'
      disabled={pending}
      aria-busy={pending}
      onClick={() => {
        writePosition(moved(position, next));
        start(() => {
          router.push(next.href);
          router.refresh();
        });
      }}
    >
      <small>{t(locale, next.axis === 'manga' ? 'readNextChapter' : 'readNextEpisode')}</small>
      <span>{numberedTitle(type, next.n, locale) ?? next.n}</span>
      <Pending on={pending} />
    </button>
  );
}
