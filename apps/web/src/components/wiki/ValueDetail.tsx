'use client';
/**
 * A value with its record: where it comes from, since when, and how far
 * a person has checked it. Dashed while it is still to verify; the
 * record opens after 300 ms on hover, at once on a tap or the keyboard,
 * and closes without delay.
 */
import { Popover } from '@base-ui/react/popover';
import Link from 'next/link';
import { Fragment, type ReactElement } from 'react';
import type { ReviewStatusView } from '../../../server/views';
import { type ChromeKey, type Locale, t, tf } from '../../lib/chrome';

export type DetailRef = {
  readonly label: string;
  readonly href: string;
  /** True for a databook card or an SBS: where the value was said, not when. */
  readonly said: boolean;
};

export type ValueRecord = {
  readonly label: string;
  readonly display: string;
  readonly status: ReviewStatusView;
  readonly since: DetailRef | null;
  readonly until: DetailRef | null;
  readonly event: DetailRef | null;
  readonly epistemic: string | null;
  readonly actual: string | null;
  readonly qualifiers: readonly { readonly label: string; readonly value: string; }[];
  readonly fixHref: string;
};

const STATUS_KEY: Readonly<Record<ReviewStatusView, ChromeKey>> = {
  reviewed: 'statusReviewed',
  auto_imported: 'statusToVerify',
  not_reviewed: 'statusNotReviewed',
  flagged: 'statusFlagged',
};

export function ValueDetail(
  { locale, record }: { readonly locale: Locale; readonly record: ValueRecord; },
): ReactElement {
  const unverified = record.status !== 'reviewed';
  const tone = record.status === 'flagged' ? 'val flag' : unverified ? 'val unv' : 'val';
  return (
    <Popover.Root>
      <Popover.Trigger
        className={tone}
        data-look-allow='a value of the box, which wraps like the text around it'
        openOnHover
        delay={300}
        closeDelay={0}
        aria-label={tf(locale, 'valueDetail', { label: `${record.label}, ${record.display}` })}
      >
        {record.display}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side='bottom' align='start' sideOffset={6} collisionPadding={16}>
          <Popover.Popup className='dpop'>
            <Popover.Title className='v'>{record.display}</Popover.Title>
            <span className={unverified ? 'st unv' : 'st'}>
              {t(locale, STATUS_KEY[record.status])}
            </span>
            <dl>
              {record.since === null ? null : (
                <>
                  <dt>{t(locale, record.since.said ? 'detailSaidIn' : 'detailSince')}</dt>
                  <dd>
                    <Link className='ln' href={record.since.href}>{record.since.label}</Link>
                  </dd>
                </>
              )}
              {record.until === null ? null : (
                <>
                  <dt>{t(locale, 'detailUntil')}</dt>
                  <dd>
                    <Link className='ln' href={record.until.href}>{record.until.label}</Link>
                  </dd>
                </>
              )}
              {record.event === null ? null : (
                <>
                  <dt>{t(locale, 'detailEvent')}</dt>
                  <dd>
                    <Link className='ln' href={record.event.href}>{record.event.label}</Link>
                  </dd>
                </>
              )}
              {record.epistemic === null ? null : (
                <>
                  <dt>{t(locale, 'detailStatus')}</dt>
                  <dd>
                    {record.actual === null
                      ? record.epistemic
                      : `${record.epistemic}. ${tf(locale, 'inTruth', { value: record.actual })}`}
                  </dd>
                </>
              )}
              {record.qualifiers.map((qualifier) => (
                <Fragment key={qualifier.label}>
                  <dt>{qualifier.label}</dt>
                  <dd>{qualifier.value}</dd>
                </Fragment>
              ))}
            </dl>
            <div className='acts2'>
              <a href={record.fixHref} rel='noreferrer'>{t(locale, 'suggestFix')}</a>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
