'use client';
/**
 * Shown on a page drawn short of the whole wiki: when the reader has
 * said nothing yet (the page stops at its first appearance), or when
 * the page lies past their position. It says so, with the ways out; on
 * a chapter or an episode, the first of them is « J'ai lu ce chapitre ».
 */
import { useRouter } from 'next/navigation';
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { type Position, writePosition } from '../../lib/position';
import type { ReadMark } from '../../lib/read-mark';
import { useChrome } from '../site/chrome-context';
import { ReadHereButton } from './ReadMark';

type Props = {
  readonly locale: Locale;
  /** « Tu vois Luffy tel qu’au chapitre 1. » when the page was drawn at a first appearance. */
  readonly lead: string | null;
  /** The sentence after it: what a position changes on this page. */
  readonly more: string;
  readonly extent: Position;
  /** The position as the reader gave it. */
  readonly position: Position;
  /** Set on a chapter or an episode the reader has not reached. */
  readonly mark: ReadMark | null;
  /** A page nothing dates opens only at the end: no other position would open it. */
  readonly latestOnly?: boolean;
};

export function PosBar(
  { locale, lead, more, extent, position, mark, latestOnly = false }: Props,
): ReactElement {
  const router = useRouter();
  const { openPosition } = useChrome();
  const positioned = position.manga !== null || position.anime !== null;
  return (
    <div className='posbar' role='note'>
      <p>
        {lead === null ? null : <b>{lead}</b>} {more}
      </p>
      {mark === null
        ? (
          <div className='acts'>
            {latestOnly
              ? null
              : (
                <button className='btn btn-1' type='button' onClick={() => openPosition()}>
                  {t(locale, positioned ? 'homeChange' : 'positionNone')}
                </button>
              )}
            <button
              className={latestOnly ? 'btn btn-1' : 'btn btn-2'}
              type='button'
              onClick={() => {
                writePosition(extent);
                router.refresh();
              }}
            >
              {t(locale, 'positionLatestShort')}
            </button>
          </div>
        )
        : (
          <div className='acts'>
            <ReadHereButton mark={mark} locale={locale} />
            <button className='btn btn-2' type='button' onClick={() => openPosition(mark.axis)}>
              {t(locale, positioned ? 'homeChange' : 'positionNone')}
            </button>
          </div>
        )}
    </div>
  );
}
