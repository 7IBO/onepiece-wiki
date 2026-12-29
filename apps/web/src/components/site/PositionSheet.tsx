'use client';
/**
 * « Où en es-tu ? »: the reader says the last chapter read or episode
 * seen. The answer is kept in a cookie on this device and the page is
 * drawn again from the server at that position; nothing past it is
 * ever sent. A card on a wide screen, a bottom sheet on a phone.
 */
import { Dialog } from '@base-ui/react/dialog';
import { type FormEvent, type ReactElement, useEffect, useId, useRef, useState } from 'react';
import type { ProgressPickerView } from '../../../server/views';
import { arcAt } from '../../lib/arcs';
import { type Locale, t, tf } from '../../lib/chrome';
import {
  type Axis,
  clearPosition,
  leadingAxis,
  parseOrdinal,
  type Position,
  writePosition,
} from '../../lib/position';
import { useChrome } from './chrome-context';

type Props = {
  readonly locale: Locale;
  readonly open: boolean;
  readonly axis: Axis | null;
  readonly cursor: Position;
  readonly extent: Position;
  readonly onOpenChange: (open: boolean) => void;
};

let pickerRequest: Promise<ProgressPickerView> | null = null;

/** The scale of arcs, fetched once per page load and only when the sheet opens. */
function loadPicker(locale: Locale): Promise<ProgressPickerView> {
  pickerRequest ??= fetch(`/api/progress-picker?locale=${locale}`).then(async (response) => {
    if (!response.ok) throw new Error(`progress picker answered ${response.status}`);
    return await response.json() as ProgressPickerView;
  });
  return pickerRequest;
}

export function PositionSheet(
  { locale, open, axis, cursor, extent, onOpenChange }: Props,
): ReactElement {
  const { refresh } = useChrome();
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState<Axis>('manga');
  const [value, setValue] = useState('');
  const [picker, setPicker] = useState<ProgressPickerView | null>(null);

  useEffect(() => {
    if (!open) return;
    const start = axis ?? leadingAxis(cursor) ?? 'manga';
    setCurrent(start);
    const at = cursor[start];
    setValue(at === null ? '' : String(at));
    loadPicker(locale).then(setPicker).catch(() => {
      pickerRequest = null;
    });
  }, [open, axis, cursor, locale]);

  const max = extent[current];
  const n = parseOrdinal(value, max);
  const arc = picker !== null && n !== null ? arcAt(picker, current, n) : null;
  const range = arc?.range[current] ?? null;
  // Where the arc starts, never where it ends: at that number it is not over.
  const hint = arc === null || range === null ? null : tf(locale, 'arcHint', {
    arc: arc.name,
    since: tf(locale, current === 'manga' ? 'sinceChapter' : 'sinceEpisode', { n: range[0] }),
  });

  const finish = (next: Position | null): void => {
    if (next === null) clearPosition();
    else writePosition(next);
    onOpenChange(false);
    refresh();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (n === null) {
      inputRef.current?.focus();
      return;
    }
    finish({ ...cursor, [current]: n });
  };

  const switchTo = (next: Axis): void => {
    setCurrent(next);
    const at = cursor[next];
    setValue(at === null ? '' : String(at));
  };

  const positioned = cursor.manga !== null || cursor.anime !== null;
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className='scrim' />
        <Dialog.Popup className='psheet' initialFocus={inputRef}>
          <div className='grab' aria-hidden='true' />
          <Dialog.Title className='h3'>{t(locale, 'positionTitle')}</Dialog.Title>
          <form onSubmit={onSubmit}>
            <div className='seg' role='group' aria-label={t(locale, 'positionAxis')}>
              {(['manga', 'anime'] as const).map((option) => (
                <button
                  key={option}
                  type='button'
                  aria-pressed={current === option}
                  onClick={() => switchTo(option)}
                >
                  {t(locale, option)}
                </button>
              ))}
            </div>
            <label htmlFor={fieldId}>
              {t(locale, current === 'manga' ? 'lastChapter' : 'lastEpisode')}
            </label>
            <div className='row'>
              <input
                ref={inputRef}
                id={fieldId}
                className='inp'
                value={value}
                onChange={(event) => setValue(event.target.value)}
                inputMode='numeric'
                autoComplete='off'
                enterKeyHint='go'
              />
              {max === null
                ? null
                : <span className='hint'>{tf(locale, 'positionOutOf', { n: max })}</span>}
            </div>
            <p className='hint arc' aria-live='polite'>
              {hint === null ? null : <b>{hint}</b>}
            </p>
            <button className='btn btn-1' type='submit'>{t(locale, 'positionApply')}</button>
          </form>
          <button className='btn btn-2' type='button' onClick={() => finish(extent)}>
            {t(locale, 'positionLatest')}
          </button>
          {positioned
            ? (
              <button className='btn btn-3' type='button' onClick={() => finish(null)}>
                {t(locale, 'positionClear')}
              </button>
            )
            : null}
          <p className='note'>{t(locale, 'positionNote')}</p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
