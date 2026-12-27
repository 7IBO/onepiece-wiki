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
import { PROGRESS_COOKIE, writePosition } from '../../lib/position';
import { movedTo, type ReadMark, type ReadNext } from '../../lib/read-mark';
import { numberedTitle } from '../../lib/refs';

/**
 * Writes the position the cookie holds now, moved to `mark`: a page left
 * open in another tab, or brought back by Back, was drawn for an older
 * one, so the rule is asked again (`movedTo`), and a cleared position
 * stays cleared but for this mark.
 */
function writeMoved(mark: ReadMark): void {
  const raw = document.cookie.split('; ').find((part) => part.startsWith(`${PROGRESS_COOKIE}=`));
  const next = movedTo(parseProgressCookie(raw?.slice(PROGRESS_COOKIE.length + 1)), mark);
  if (next !== null) writePosition(next);
}

/** A thin line after 300 ms while the page is drawn again (REFONTE.md, « Vitesse »). */
function Pending({ on }: { readonly on: boolean; }): ReactElement | null {
  return on ? <span className='lline' aria-hidden='true' /> : null;
}

/** « J'ai lu ce chapitre », in the bar of a page the reader has not reached. */
export function ReadHereButton(
  { mark, locale }: { readonly mark: ReadMark; readonly locale: Locale; },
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
        writeMoved(mark);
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
  { next, type, locale }: {
    readonly next: ReadNext;
    readonly type: string;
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
        writeMoved(next);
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
