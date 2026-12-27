/**
 * The box on the right of a page: its image when it has one, then what
 * defines it at the reader's position, each value dated and carrying its
 * record (docs/design.md, « Fiche »).
 */
import Link from 'next/link';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import type { FactView } from '../../../server/facts';
import type {
  EntityChip,
  EntityView,
  InfoboxRowView,
  PropertyEntryView,
} from '../../../server/views';
import { type ChromeKey, formatCount, type Locale, t } from '../../lib/chrome';
import { dashboardEntityUrl } from '../../lib/dashboard';
import { WORK_IMAGES_SHOWN } from '../../lib/images';
import { hrefOf, isNumbered, numberedTitle, rankLabel, refLabel } from '../../lib/refs';
import { Credit } from './Credit';
import { Ref } from './Ref';
import { type DetailRef, ValueDetail, type ValueRecord } from './ValueDetail';

/** « depuis le ch. 598 » with the reference as a link, whatever side of it the language puts words. */
export function Dated(
  { locale, keyName, chip }: {
    readonly locale: Locale;
    readonly keyName: ChromeKey;
    readonly chip: EntityChip;
  },
): ReactElement {
  const [before = '', after = ''] = t(locale, keyName).split('{ref}');
  return (
    <>
      {before}
      <Ref chip={chip} locale={locale} />
      {after}
    </>
  );
}

function detailRef(chip: EntityChip | null, locale: Locale): DetailRef | null {
  return chip === null ? null : { label: refLabel(chip, locale), href: hrefOf(chip) };
}

export function valueRecord(
  view: EntityView,
  label: string,
  entry: PropertyEntryView,
  locale: Locale,
): ValueRecord {
  return {
    label,
    display: entry.display,
    status: entry.reviewStatus,
    since: detailRef(entry.since, locale),
    until: detailRef(entry.until, locale),
    event: entry.event === null ? null : { label: entry.event.name, href: hrefOf(entry.event) },
    epistemic: entry.epistemic?.label ?? null,
    actual: entry.actualDisplay,
    qualifiers: entry.qualifiers.map((qualifier) => ({
      label: qualifier.label,
      value: qualifier.value,
    })),
    fixHref: dashboardEntityUrl(view.type, view.slug),
  };
}

/** A value as the page shows it: a link when it names another page, else its record. */
export function Value(
  { view, label, entry, locale }: {
    readonly view: EntityView;
    readonly label: string;
    readonly entry: PropertyEntryView;
    readonly locale: Locale;
  },
): ReactElement {
  if (entry.valueChip !== null) {
    return <Link className='ln' href={hrefOf(entry.valueChip)}>{entry.display}</Link>;
  }
  return <ValueDetail locale={locale} record={valueRecord(view, label, entry, locale)} />;
}

function When(
  { entry, locale }: { readonly entry: PropertyEntryView; readonly locale: Locale; },
): ReactNode {
  if (entry.until !== null) {
    return (
      <span className='when'>
        <Dated locale={locale} keyName='until' chip={entry.until} />
      </span>
    );
  }
  if (entry.since !== null) {
    return (
      <span className='when'>
        <Dated locale={locale} keyName='since' chip={entry.since} />
      </span>
    );
  }
  return null;
}

/** « du ch. 69 au ch. 95 », each end a link. */
function Span(
  { span, locale }: { readonly span: NonNullable<FactView['span']>; readonly locale: Locale; },
): ReactElement {
  const [before = '', middle = '', after = ''] = t(locale, 'fromTo').split(/\{from\}|\{to\}/);
  return (
    <>
      {before}
      <Ref chip={span.from} locale={locale} />
      {middle}
      <Ref chip={span.to} locale={locale} />
      {after}
    </>
  );
}

function FactRow(
  { item, locale }: { readonly item: FactView; readonly locale: Locale; },
): ReactElement {
  return (
    <div>
      <dt>{item.label}</dt>
      <dd>
        {item.links.length === 0
          ? item.count === null ? null : <span>{formatCount(locale, item.count)}</span>
          : (
            <span className='multi'>
              {item.links.map((chip) => (
                <Link key={chip.id} className='ln' href={hrefOf(chip)}>
                  {refLabel(chip, locale)}
                </Link>
              ))}
            </span>
          )}
        {item.span === null || !isNumbered(item.span.from) ? null : (
          <span className='when'>
            <Span span={item.span} locale={locale} />
          </span>
        )}
        {item.rank === null ? null : <span className='when'>{rankLabel(item.rank, locale)}</span>}
      </dd>
    </div>
  );
}

/**
 * A row the page's head already states: the name under its own title,
 * and the number of a page titled by it (« Chapitre 69 »).
 */
function saidAbove(view: EntityView, row: InfoboxRowView, locale: Locale): boolean {
  if (row.entry.until === null && row.entry.display === view.name) return true;
  return view.sequence !== null && row.id === view.sequence.propertyId
    && numberedTitle(view.type, view.sequence.number, locale) !== null;
}

export function Infobox(
  { view, locale }: { readonly view: EntityView; readonly locale: Locale; },
): ReactElement | null {
  const rows: ReactElement[] = [];
  // Where the page sits (its volume, its arc, an arc's saga) comes first;
  // what it holds and counts, after its own facts.
  for (const item of view.facts) {
    if (item.rank !== null) {
      rows.push(<FactRow key={`f:${item.key}`} item={item} locale={locale} />);
    }
  }
  for (const row of view.infobox) {
    if (saidAbove(view, row, locale)) continue;
    rows.push(
      <div key={`p:${row.id}`}>
        <dt>{row.label}</dt>
        <dd>
          <Value view={view} label={row.label} entry={row.entry} locale={locale} />
          <When entry={row.entry} locale={locale} />
        </dd>
      </div>,
    );
  }
  for (const item of view.facts) {
    if (item.rank === null) {
      rows.push(<FactRow key={`f:${item.key}`} item={item} locale={locale} />);
    }
  }
  for (const relation of view.infoboxRelations) {
    if (relation.chips.length === 0) continue;
    rows.push(
      <div key={`r:${relation.key}`}>
        <dt>{relation.label}</dt>
        <dd>
          <span className='multi'>
            {relation.chips.map((chip) => (
              <Link key={chip.id} className='ln' href={hrefOf(chip)}>{chip.name}</Link>
            ))}
          </span>
        </dd>
      </div>,
    );
  }
  if (view.firstAppearance !== null) {
    rows.push(
      <div key='first'>
        <dt>{t(locale, 'firstAppearance')}</dt>
        <dd>
          <Link className='ln' href={hrefOf(view.firstAppearance)}>
            {refLabel(view.firstAppearance, locale)}
          </Link>
          {view.firstAppearance.name === refLabel(view.firstAppearance, locale)
            ? null
            : <span className='when'>{view.firstAppearance.name}</span>}
        </dd>
      </div>,
    );
  }
  const image = WORK_IMAGES_SHOWN ? view.image : null;
  if (image === null && rows.length === 0) return null;
  return (
    <aside className='ibox' aria-label={t(locale, 'infobox')}>
      {image === null ? null : (
        <div className='pic'>
          <img
            src={image.url}
            alt={image.alt}
            width={image.width ?? undefined}
            height={image.height ?? undefined}
            decoding='async'
          />
          {image.attribution === null ? null : <Credit locale={locale} text={image.attribution} />}
        </div>
      )}
      {rows.length === 0
        ? null
        : <dl>{rows.map((row) => <Fragment key={row.key}>{row}</Fragment>)}</dl>}
      <p className='ft'>
        <a href={dashboardEntityUrl(view.type, view.slug)} rel='noreferrer'>
          {t(locale, 'suggestFix')}
        </a>
      </p>
    </aside>
  );
}
