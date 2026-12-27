'use client';
/** The home page's two buttons: set a position, or move it on by one. */
import { useRouter } from 'next/navigation';
import type { ReactElement } from 'react';
import { type Locale, t } from '../../lib/chrome';
import { type Axis, type Position, writePosition } from '../../lib/position';
import { useChrome } from '../site/chrome-context';

type Props = {
  readonly locale: Locale;
  readonly cursor: Position;
  readonly extent: Position;
  /** The axis the reader leads with; null when they have said nothing. */
  readonly axis: Axis | null;
};

export function HomeActions({ locale, cursor, extent, axis }: Props): ReactElement {
  const router = useRouter();
  const { openPosition } = useChrome();
  const save = (next: Position): void => {
    writePosition(next);
    router.refresh();
  };
  if (axis === null) {
    return (
      <div className='acts'>
        <button className='btn btn-1' type='button' onClick={() => openPosition()}>
          {t(locale, 'positionNone')}
        </button>
        <button className='btn btn-2' type='button' onClick={() => save(extent)}>
          {t(locale, 'positionLatestShort')}
        </button>
      </div>
    );
  }
  const at = cursor[axis];
  const last = extent[axis];
  const canStep = at !== null && (last === null || at < last);
  return (
    <div className='acts'>
      {canStep
        ? (
          <button
            className='btn btn-1'
            type='button'
            onClick={() => save({ ...cursor, [axis]: (at ?? 0) + 1 })}
          >
            {t(locale, axis === 'manga' ? 'homeNextChapter' : 'homeNextEpisode')}
          </button>
        )
        : null}
      <button className='btn btn-2' type='button' onClick={() => openPosition(axis)}>
        {t(locale, 'homeChange')}
      </button>
    </div>
  );
}
