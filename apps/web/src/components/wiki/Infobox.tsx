/**
 * The box on the right of a page: its image when it has one, then what
 * defines it at the reader's position, each value dated and carrying its
 * record (docs/design.md, « Fiche »).
 */
import Link from 'next/link';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import type { FactSpanView, FactView } from '../../../server/facts';
import type { EntityChip, EntityView, PropertyEntryView } from '../../../server/views';
import { type Locale, t } from '../../lib/chrome';
import { dashboardEntityUrl } from '../../lib/dashboard';
import { LIST_PREVIEW } from '../../lib/fiche-tabs';
import { saidAbove } from '../../lib/heading';
import { WORK_IMAGES_SHOWN } from '../../lib/images';
import { countLabel, hrefOf, isNumbered, rankLabel, refLabel, saidIn } from '../../lib/refs';
import { Credit } from './Credit';
import { Ref } from './Ref';
import { type DetailRef, ValueDetail, type ValueRecord } from './ValueDetail';

/**
 * « depuis le ch. 598 » with the reference as a link, whatever side of it
 * the language puts words. A databook card or an SBS is where the value
 * was said, not a moment: « d’après la fiche de databook 0559 ».
 */
export function Dated(
  { locale, keyName, chip }: {
    readonly locale: Locale;
    readonly keyName: 'since' | 'until';
    readonly chip: EntityChip;
  },
): ReactElement {
  const said = saidIn(chip, locale);
  const key = said !== null && keyName === 'since' ? 'saidIn' : keyName;
  const [before = '', after = ''] = t(locale, key).split('{ref}');
  return (
    <>
      {before}
      {said === null
        ? <Ref chip={chip} locale={locale} />
        : <Link className='ch' href={hrefOf(chip)}>{said}</Link>}
      {after}
    </>
  );
}

function detailRef(chip: EntityChip | null, locale: Locale): DetailRef | null {
  if (chip === null) return null;
  const said = saidIn(chip, locale);
  return { label: said ?? refLabel(chip, locale), href: hrefOf(chip), said: said !== null };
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
    event: entry.event === null
      ? null
      : { label: entry.event.name, href: hrefOf(entry.event), said: false },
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

/** « du ch. 69 au ch. 95 », « entre l’ép. 1 et l’ép. 9 » when numbers are missing between. */
function Span(
  { span, locale }: { readonly span: FactSpanView; readonly locale: Locale; },
): ReactElement {
  const vowel = /^[aeiouyhéèêàâîôû]/i.test(refLabel(span.from, locale));
  const key = span.contiguous
    ? vowel ? 'fromToVowel' : 'fromTo'
    : vowel
    ? 'betweenVowel'
    : 'between';
  const [before = '', middle = '', after = ''] = t(locale, key).split(/\{from\}|\{to\}/);
  return (
    <>
      {before}
      <Link className='ln' href={hrefOf(span.from)}>{refLabel(span.from, locale)}</Link>
      {middle}
      <Link className='ln' href={hrefOf(span.to)}>{refLabel(span.to, locale)}</Link>
      {after}
    </>
  );
}

/** A row's own label where the relation's would read oddly in a box (ADR-091). */
function factLabel(item: FactView, locale: Locale): string {
  const target = item.links[0]?.type ?? item.span?.from.type;
  if (item.key === 'adapted-by' && target === 'anime-episode') return t(locale, 'factInAnime');
  if (item.key === 'adapted-by.inverse' && target === 'manga-chapter') {
    return t(locale, 'factBasedOn');
  }
  return item.label;
}

/**
 * A derived row. A run of numbered pages reads as a span (« du ch. 69 au
 * ch. 95 »), its count under it; pages named by their name are listed; a
 * single page is a link, its name under its number. « Tome : 8 », not
 * « Tome : tome 8 ».
 */
function FactRow(
  { item, locale }: { readonly item: FactView; readonly locale: Locale; },
): ReactElement {
  const span = item.span !== null && isNumbered(item.span.from) ? item.span : null;
  const only = item.links.length === 1 ? item.links[0] : undefined;
  let main: ReactNode = null;
  let under: string | null = null;
  if (span !== null) {
    main = (
      <span className='span'>
        <Span span={span} locale={locale} />
      </span>
    );
    if (item.count !== null) under = countLabel(item.count, item.countType, item.complete, locale);
  } else if (only !== undefined) {
    // « Tome : 8 », its label already says what the number is.
    const bare = isNumbered(only) && (item.key === only.type || item.key === `across:${only.type}`);
    main = (
      <Link className='ln' href={hrefOf(only)}>
        {bare ? only.slug : refLabel(only, locale)}
      </Link>
    );
    if (!bare && refLabel(only, locale) !== only.name) under = only.name;
    // One page of a container still running is not all it holds.
    if (item.key.startsWith('holds:') && item.count !== null && !item.complete) {
      under = countLabel(item.count, item.countType, false, locale);
    }
  } else if (item.links.length > 0) {
    main = (
      <span className='multi'>
        {item.links.map((chip) => (
          <Link key={chip.id} className='ln' href={hrefOf(chip)}>{refLabel(chip, locale)}</Link>
        ))}
      </span>
    );
  } else if (item.count !== null) {
    main = <span>{countLabel(item.count, item.countType, item.complete, locale)}</span>;
  }
  return (
    <div>
      <dt>{factLabel(item, locale)}</dt>
      <dd>
        {main}
        {under === null ? null : <span className='when'>{under}</span>}
        {item.rank === null ? null : <span className='when'>{rankLabel(item.rank, locale)}</span>}
      </dd>
    </div>
  );
}

/** Where a page sits and what adapts it lead the box; a crew's size follows its captain. */
function factGroup(item: FactView): 'top' | 'tail' | 'after' {
  if (item.rank !== null || item.key.startsWith('adapted-by')) return 'top';
  return item.key === 'members' ? 'tail' : 'after';
}

/** The pages a first appearance would repeat: the start of a span, or a page a row names. */
function namedByFacts(facts: readonly FactView[]): ReadonlySet<string> {
  return new Set(facts.flatMap((item) => [
    ...item.links.map((chip) => chip.id),
    ...(item.span === null ? [] : [item.span.from.id]),
  ]));
}

export function Infobox(
  { view, locale }: { readonly view: EntityView; readonly locale: Locale; },
): ReactElement | null {
  const rows: ReactElement[] = [];
  const factRows = (group: 'top' | 'tail' | 'after'): void => {
    for (const item of view.facts) {
      if (factGroup(item) !== group) continue;
      if (item.key === 'members' && (item.count ?? 0) <= LIST_PREVIEW) continue;
      rows.push(<FactRow key={`f:${item.key}`} item={item} locale={locale} />);
    }
  };
  factRows('top');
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
  factRows('after');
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
  factRows('tail');
  const first = view.firstAppearance;
  if (first !== null && !namedByFacts(view.facts).has(first.id)) {
    const other = view.firstBesides;
    rows.push(
      <div key='first'>
        <dt>{t(locale, 'firstAppearance')}</dt>
        <dd>
          {other === null
            ? <Link className='ln' href={hrefOf(first)}>{refLabel(first, locale)}</Link>
            : (
              // One line for the pair (the cell stacks its children), and no
              // title under it: the title is the chapter's, not the episode's.
              <span className='span'>
                <Link className='ln' href={hrefOf(first)}>{refLabel(first, locale)}</Link>
                <span className='sep' aria-hidden='true'>·</span>
                <Link className='ln' href={hrefOf(other)}>{refLabel(other, locale)}</Link>
              </span>
            )}
          {other !== null || first.name === refLabel(first, locale)
            ? null
            : <span className='when'>{first.name}</span>}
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
