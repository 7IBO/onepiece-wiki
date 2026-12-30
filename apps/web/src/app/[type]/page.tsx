import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache, type ReactElement, type ReactNode } from 'react';
import { buildTypeListView, type EntityListItem, type TypeListView } from '../../../server/views';
import { ChevronDownIcon, SearchIcon } from '../../components/site/icons';
import { Card, CardGrid } from '../../components/wiki/Cards';
import { Hero } from '../../components/wiki/Hero';
import { Row, RowList } from '../../components/wiki/Rows';
import { type ChromeKey, formatCount, type Locale, t, tf } from '../../lib/chrome';
import { sectionGlyph } from '../../lib/featured';
import { typeHue } from '../../lib/hue';
import {
  applyListQuery,
  isFiltered,
  listHref,
  type ListQuery,
  PAGE_SIZE,
  readListQuery,
  type Sort,
  sortItems,
  sortsOf,
} from '../../lib/list-query';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata, typeListDescription } from '../../lib/seo';
import { isSlug } from '../../lib/slug';

type Search = Readonly<Record<string, string | string[] | undefined>>;
type Props = {
  readonly params: Promise<{ readonly type: string; }>;
  readonly searchParams: Promise<Search>;
};

/** Types listed as cards; numbered works and objects read better as rows (ADR-091). */
const CARD_TYPES: ReadonlySet<string> = new Set([
  'character',
  'crew',
  'organization',
  'devil-fruit',
  'location',
  'volume',
  'ship',
]);

const SORT_LABEL = {
  presence: 'sortPresence',
  arrival: 'sortArrival',
  name: 'sortName',
} as const satisfies Readonly<Record<Sort, ChromeKey>>;

const load = cache(async (type: string) => {
  if (!isSlug(type)) return null;
  const reader = await readReader();
  const view = await buildTypeListView(type, reader.locale, reader.gate);
  return view === null ? null : { reader, view };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await load((await params).type);
  if (loaded === null) return {};
  const { view, reader } = loaded;
  return pageMetadata(view.label, {
    description: typeListDescription(view, reader.locale),
    canonical: canonicalUrl(`/${view.urlSegment}`),
    indexable: true,
  });
}

/** « ch. 1 » for a chapter, « ép. 1 » for an episode: the number a reader looks for in those lists. */
function ordinalLabel(view: TypeListView, item: EntityListItem, locale: Locale): string | null {
  // « Tome 103 » already says its number.
  if (item.ordinal === null || item.name.endsWith(` ${item.ordinal}`)) return null;
  if (view.type === 'manga-chapter') return tf(locale, 'chapterShort', { n: item.ordinal });
  if (view.type === 'anime-episode') return tf(locale, 'episodeShort', { n: item.ordinal });
  return String(item.ordinal);
}

/** The filters of the list, and its order at the end of the same line. */
function Filters({ view, query, base, locale, children }: {
  readonly view: TypeListView;
  readonly query: ListQuery;
  readonly base: string;
  readonly locale: Locale;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div className='bar'>
      <form className='fld' action={base} role='search'>
        <SearchIcon />
        {Object.entries(query.facets).map(([facet, value]) => (
          <input key={facet} type='hidden' name={facet} value={value} />
        ))}
        {query.sort === null ? null : <input type='hidden' name='sort' value={query.sort} />}
        <input
          type='search'
          name='q'
          defaultValue={query.name}
          placeholder={t(locale, 'filterName')}
          aria-label={t(locale, 'filterName')}
        />
      </form>
      {view.facets.map((facet) => {
        const chosen = query.facets[facet.id];
        const label = facet.options.find((option) => option.value === chosen)?.label;
        return (
          <details key={facet.id} className='ddw'>
            <summary className={chosen === undefined ? 'dd' : 'dd on'}>
              {label === undefined
                ? facet.label
                : tf(locale, 'labelled', { label: facet.label, value: label })}
              <ChevronDownIcon />
            </summary>
            <div className='ddm'>
              <Link
                href={listHref(base, query, { facet: facet.id, value: null })}
                aria-current={chosen === undefined ? 'true' : undefined}
              >
                {t(locale, 'filterAll')}
              </Link>
              {facet.options.map((option) => (
                <Link
                  key={option.value}
                  href={listHref(base, query, { facet: facet.id, value: option.value })}
                  aria-current={chosen === option.value ? 'true' : undefined}
                >
                  <span>{option.label}</span>
                  <span className='f3 tab'>{formatCount(locale, option.count)}</span>
                </Link>
              ))}
            </div>
          </details>
        );
      })}
      {Object.keys(query.facets).length === 0 && query.name === ''
        ? null
        : (
          <Link
            className='btn btn-3'
            href={query.sort === null ? base : `${base}?sort=${query.sort}`}
          >
            {t(locale, 'filterReset')}
          </Link>
        )}
      {children}
    </div>
  );
}

export default async function TypeListPage({ params, searchParams }: Props): Promise<ReactElement> {
  const { type } = await params;
  const loaded = await load(type);
  if (loaded === null) notFound();
  const { view, reader } = loaded;
  const { locale } = reader;
  if (type !== view.urlSegment) permanentRedirect(`/${view.urlSegment}`);
  const base = `/${view.urlSegment}`;
  const query = readListQuery(await searchParams, view.facets);
  // With no position, a card says neither epithet nor status: the latest
  // one tells the story (ADR-134). What a fruit is stays.
  const told = (item: EntityListItem): string => {
    // A cover says its title; its number is what a reader looks for.
    if (view.type === 'volume' && item.ordinal !== null) {
      const number = tf(locale, 'volumeTitle', { n: item.ordinal });
      return item.name === number ? '' : number;
    }
    const says = reader.positioned
      ? [item.secondary, item.tag]
      : [view.type === 'character' ? null : item.secondary];
    return says.filter((part) => part !== null).join(' · ');
  };
  const sorts = sortsOf(view.items);
  const sort = sorts.find((known) => known === query.sort) ?? sorts[0] ?? null;
  const found = applyListQuery(view.items, query);
  const matching = sort === null ? found : sortItems(found, sort);
  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const page = Math.min(query.page, pages);
  const shown = matching.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const count = formatCount(locale, matching.length);
  return (
    <>
      <Hero hue={typeHue(view.type)} title={view.label} large={sectionGlyph(base)} low>
        {/* With nothing to list, the line below says so once. */}
        {matching.length === 0 ? null : (
          <p className='lead'>
            {reader.positioned
              ? tf(locale, matching.length === 1 ? 'listCountOne' : 'listCount', { n: count })
              : tf(locale, matching.length === 1 ? 'listCountAllOne' : 'listCountAll', {
                n: count,
              })}
          </p>
        )}
      </Hero>
      {view.facets.length > 0 || sorts.length > 1 || view.items.length > 12
        ? (
          <Filters view={view} query={query} base={base} locale={locale}>
            {sorts.length < 2 || shown.length < 2
              ? null
              : (
                <nav className='sorts' aria-label={t(locale, 'sortLabel')}>
                  {sorts.map((option) => (
                    <Link
                      key={option}
                      href={listHref(base, query, { sort: option })}
                      aria-current={option === sort ? 'true' : undefined}
                      scroll={false}
                    >
                      {t(locale, SORT_LABEL[option])}
                    </Link>
                  ))}
                </nav>
              )}
          </Filters>
        )
        : null}
      <section className='sec lsec'>
        {shown.length === 0
          ? (
            <p className='empty'>
              {t(locale, isFiltered(query) ? 'listEmptyFilter' : 'listEmpty')}
            </p>
          )
          : CARD_TYPES.has(view.type)
          ? (
            <CardGrid>
              {shown.map((item) => (
                <Card
                  key={item.slug}
                  href={`${base}/${item.slug}`}
                  type={view.type}
                  slug={item.slug}
                  name={item.name}
                  native={item.native}
                  image={item.image}
                  faces={item.faces}
                  number={item.ordinal}
                  detail={told(item)}
                />
              ))}
            </CardGrid>
          )
          : (
            <RowList cols>
              {shown.map((item) => (
                <Row
                  key={item.slug}
                  href={`${base}/${item.slug}`}
                  name={item.name}
                  image={item.image}
                  // The number stands on the right already: it is not said twice.
                  detail={[item.secondary, item.tag]
                    .filter((part) => part !== null && part !== String(item.ordinal))
                    .join(' · ')}
                  meta={ordinalLabel(view, item, locale)}
                />
              ))}
            </RowList>
          )}
        {pages <= 1 ? null : (
          <nav className='pager' aria-label={t(locale, 'pagination')}>
            {page <= 1 ? <span /> : (
              <Link href={listHref(base, query, { page: page - 1 })}>
                <small>{t(locale, 'previous')}</small>
                <span>{tf(locale, 'pageOf', { n: page - 1, total: pages })}</span>
              </Link>
            )}
            {page >= pages
              ? null
              : (
                <Link className='next' href={listHref(base, query, { page: page + 1 })}>
                  <small>{t(locale, 'next')}</small>
                  <span>{tf(locale, 'pageOf', { n: page + 1, total: pages })}</span>
                </Link>
              )}
          </nav>
        )}
      </section>
    </>
  );
}
