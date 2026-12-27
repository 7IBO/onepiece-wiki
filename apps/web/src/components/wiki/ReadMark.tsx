'use client';
/**
 * The buttons that move the reader's position from a chapter or an
 * episode page. Only the reader's own axis moves; the other keeps what
 * they said of it. The header shows the new position at once: the
 * refresh redraws the layout, which navigation alone leaves as it was.
 */
import { useRouter } from 'next/navigation';
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { type Position, writePosition } from '../../lib/position';
import type { ReadMark, ReadNext } from '../../lib/read-mark';
import { numberedTitle } from '../../lib/refs';

function moved(position: Position, mark: ReadMark): Position {
  return { ...position, [mark.axis]: mark.n };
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
  return (
    <button
      className='btn btn-1'
      type='button'
      onClick={() => {
        writePosition(moved(position, mark));
        router.refresh();
      }}
    >
      {t(locale, mark.axis === 'manga' ? 'readThisChapter' : 'readThisEpisode')}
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
  return (
    <button
      className='next'
      type='button'
      onClick={() => {
        writePosition(moved(position, next));
        router.push(next.href);
        router.refresh();
      }}
    >
      <small>{t(locale, next.axis === 'manga' ? 'readNextChapter' : 'readNextEpisode')}</small>
      <span>{numberedTitle(type, next.n, locale) ?? next.n}</span>
    </button>
  );
}
