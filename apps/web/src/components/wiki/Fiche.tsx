/**
 * A page of the wiki and each of its tabs: the same head on every tab
 * (section, name, Japanese), the tabs, then the article with the box of
 * facts on the right (docs/design.md, « Fiche », and « Les autres
 * fiches »). One template for every type; only the rows of the box, the
 * blocks of the article and the tabs change from one type to another.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { cache, type ReactElement } from 'react';
import { isEntityOpened } from '../../../server/sitemap';
import type { EntityView } from '../../../server/views';
import { type Locale, t, tf } from '../../lib/chrome';
import { loadFiche } from '../../lib/fiche';
import { type FicheTab, ficheTabs, findTab } from '../../lib/fiche-tabs';
import { buildNav } from '../../lib/nav';
import { readReader } from '../../lib/reader';
import { refPhrase } from '../../lib/refs';
import { SCOPE_PATTERN } from '../../lib/scope';
import { canonicalUrl, pageMetadata, sectionDescription } from '../../lib/seo';
import { isSlug } from '../../lib/slug';
import { Overview, TabBody } from './FicheSections';
import { Infobox } from './Infobox';
import { PosBar } from './PosBar';

export type FicheParams = { readonly type: string; readonly slug: string; };
export type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

export function scopeOf(search: SearchParams): string | null {
  const raw = search['scope'];
  return typeof raw === 'string' && SCOPE_PATTERN.test(raw) ? raw : null;
}

const load = cache(async (type: string, slug: string, scope: string | null) => {
  if (!isSlug(type) || !isSlug(slug)) return null;
  const reader = await readReader();
  const loaded = await loadFiche(type, slug, reader, scope);
  return loaded === null ? null : { reader, ...loaded };
});

function pathOf(
  view: { readonly urlSegment: string; readonly slug: string; },
  section: string,
): string {
  return section === ''
    ? `/${view.urlSegment}/${view.slug}`
    : `/${view.urlSegment}/${view.slug}/${section}`;
}

export async function ficheMetadata(
  params: FicheParams,
  section: string,
  search: SearchParams,
): Promise<Metadata> {
  const loaded = await load(params.type, params.slug, scopeOf(search));
  if (loaded === null) return {};
  const { view, reader } = loaded;
  const tab = view.kind === 'entity' ? findTab(ficheTabs(view, reader.locale), section) : null;
  const tabLabel = section === '' || tab === null ? null : tab.label;
  return pageMetadata(tabLabel === null ? view.name : `${view.name}, ${tabLabel}`, {
    description: sectionDescription(view, tabLabel, reader.locale),
    canonical: canonicalUrl(pathOf(view, section)),
    indexable: section === '' && view.kind === 'entity'
      && await isEntityOpened(view.type, view.slug),
  });
}

function Tabs({ view, tabs, current, locale }: {
  readonly view: EntityView;
  readonly tabs: readonly FicheTab[];
  readonly current: string;
  readonly locale: Locale;
}): ReactElement {
  return (
    <nav className='stabs' aria-label={t(locale, 'tabsLabel')}>
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={pathOf(view, tab.id)}
          aria-current={tab.id === current ? 'page' : undefined}
          scroll={false}
        >
          {tab.label}
          {tab.count === null ? null : <span className='cnt'>{tab.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export async function Fiche({ params, section, search }: {
  readonly params: FicheParams;
  readonly section: string;
  readonly search: SearchParams;
}): Promise<ReactElement> {
  const loaded = await load(params.type, params.slug, scopeOf(search));
  if (loaded === null) notFound();
  const { view, reader, firstSight, unpositioned } = loaded;
  const { locale } = reader;
  // A type named by its id (`/character/…`) or an old slug answers at its canonical address.
  if (params.type !== view.urlSegment || params.slug !== view.slug) {
    permanentRedirect(pathOf(view, section));
  }

  const nav = await buildNav(reader);
  const sectionLabel =
    nav.flatMap((group) => group.items).find((item) => item.href === `/${view.urlSegment}`)?.label
      ?? view.typeLabel;
  const head = (
    <header className='ahead'>
      <nav className='crumb' aria-label={t(locale, 'railLabel')}>
        <Link href={`/${view.urlSegment}`}>{sectionLabel}</Link>
      </nav>
      <h1 className='h1'>{view.name}</h1>
      {view.kind === 'entity' && view.original !== null
        ? (
          <p className='orig'>
            <span className='jp' lang='ja'>{view.original.ja}</span>
            {view.original.latn === null ? null : <span lang='ja-Latn'>{view.original.latn}</span>}
          </p>
        )
        : null}
    </header>
  );

  if (view.kind === 'gated') {
    if (section !== '') notFound();
    return (
      <>
        {head}
        <PosBar
          locale={locale}
          lead={t(locale, 'gatedTitle')}
          more={tf(locale, 'gatedLead', { name: view.name })}
          extent={reader.extent}
        />
      </>
    );
  }

  const tabs = ficheTabs(view, locale);
  const tab = findTab(tabs, section);
  if (tab === null) notFound();
  const overview = section === '';
  return (
    <>
      {head}
      {unpositioned
        ? (
          <PosBar
            locale={locale}
            lead={firstSight === null
              ? null
              : tf(locale, 'firstSight', { name: view.name, where: refPhrase(firstSight, locale) })}
            more={t(locale, 'firstSightMore')}
            extent={reader.extent}
          />
        )
        : null}
      <Tabs view={view} tabs={tabs} current={section} locale={locale} />
      <div className={overview ? 'art' : 'art solo'}>
        {overview ? <Infobox view={view} locale={locale} /> : null}
        <article className='body'>
          {overview
            ? <Overview view={view} locale={locale} tabs={tabs} />
            : <TabBody view={view} locale={locale} tab={tab} />}
        </article>
      </div>
    </>
  );
}
