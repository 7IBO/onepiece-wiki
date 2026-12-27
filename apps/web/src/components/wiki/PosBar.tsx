'use client';
/**
 * Shown on a page when the reader has said nothing yet: the page is
 * drawn as at its first appearance, and this line says so, with the two
 * ways out.
 */
import { useRouter } from 'next/navigation';
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { type Position, writePosition } from '../../lib/position';
import { useChrome } from '../site/chrome-context';

type Props = {
  readonly locale: Locale;
  /** « Tu vois Luffy tel qu’au chapitre 1. » when the page was drawn at a first appearance. */
  readonly lead: string | null;
  /** The sentence after it: what a position changes on this page. */
  readonly more: string;
  readonly extent: Position;
};

export function PosBar({ locale, lead, more, extent }: Props): ReactElement {
  const router = useRouter();
  const { openPosition } = useChrome();
  return (
    <div className='posbar' role='note'>
      <p>
        {lead === null ? null : <b>{lead}</b>} {more}
      </p>
      <div className='acts'>
        <button className='btn btn-1' type='button' onClick={() => openPosition()}>
          {t(locale, 'positionNone')}
        </button>
        <button
          className='btn btn-2'
          type='button'
          onClick={() => {
            writePosition(extent);
            router.refresh();
          }}
        >
          {t(locale, 'positionLatestShort')}
        </button>
      </div>
    </div>
  );
}
