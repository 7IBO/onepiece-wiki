import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { buildSearchView, type SearchView } from '../../../server/search';
import { SearchIcon } from '../../components/site/icons';
import { Row, RowList } from '../../components/wiki/Rows';
import { type ChromeKey, formatCount, t, tf } from '../../lib/chrome';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata } from '../../lib/seo';

type Props = {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
};

function queryOf(raw: string | string[] | undefined): string {
  return typeof raw === 'string' ? raw.trim().slice(0, 120) : '';
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { locale } = await readReader();
  const q = queryOf((await searchParams)['q']);
  return pageMetadata(
    q === ''
      ? t(locale, 'searchTitle')
      : tf(locale, 'labelled', { label: t(locale, 'searchTitle'), value: q }),
    {
      description: t(locale, 'seoSearch'),
      canonical: canonicalUrl('/search'),
      indexable: false,
    },
  );
}

/** The line above the results: how many, how close, and up to where. */
function countKey(view: SearchView, positioned: boolean): ChromeKey {
  if (view.truncated) return positioned ? 'searchCountTop' : 'searchCountTopAll';
  if (view.results.length === 1) {
    if (view.approximate) return positioned ? 'searchCountOneApprox' : 'searchCountOneApproxAll';
    return positioned ? 'searchCountOne' : 'searchCountOneAll';
  }
  if (view.approximate) return positioned ? 'searchCountApprox' : 'searchCountApproxAll';
  return positioned ? 'searchCount' : 'searchCountAll';
}

export default async function SearchPage({ searchParams }: Props): Promise<ReactElement> {
  const reader = await readReader();
  const { locale } = reader;
  const q = queryOf((await searchParams)['q']);
  const view = q === '' ? null : await buildSearchView(q, locale, reader.gate);
  return (
    <>
      <header className='ahead plain'>
        <h1 className='h1'>{t(locale, 'searchTitle')}</h1>
      </header>
      <div className='bar'>
        <form className='fld wide' action='/search' role='search'>
          <SearchIcon />
          <input
            type='search'
            name='q'
            defaultValue={q}
            placeholder={t(locale, 'searchPlaceholder')}
            aria-label={t(locale, 'search')}
          />
        </form>
      </div>
      <section className='sec lsec'>
        {view === null
          ? <p className='note'>{t(locale, reader.positioned ? 'searchHint' : 'searchHintAll')}</p>
          : null}
        {view !== null && view.results.length === 0
          ? (
            <p className='empty'>
              {t(locale, reader.positioned ? 'searchNoResult' : 'searchNoResultAll')}
            </p>
          )
          : null}
        {view !== null && view.results.length > 0
          ? (
            <>
              <p className='note'>
                {tf(locale, countKey(view, reader.positioned), {
                  n: formatCount(locale, view.results.length),
                })}
              </p>
              <RowList>
                {view.results.map((result) => (
                  <Row
                    key={result.id}
                    href={`/${result.urlSegment}/${result.slug}`}
                    name={result.name}
                    image={result.image}
                    detail={result.matched === null
                      ? result.secondary
                      : tf(locale, 'labelled', {
                        label: result.matchedLabel ?? '',
                        value: result.matched,
                      })}
                    meta={result.typeLabel}
                  />
                ))}
              </RowList>
            </>
          )
          : null}
      </section>
    </>
  );
}
