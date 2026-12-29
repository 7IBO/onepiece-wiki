/**
 * A page of the wiki and each of its tabs: the same head on every tab
 * (section, name, Japanese), the tabs, then the article with the box of
 * facts on the right (docs/design.md, « Fiche », and « Les autres
 * fiches »). One template for every type; only the rows of the box, the
 * blocks of the article and the tabs change from one type to another.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { cache, type ReactElement } from 'react';
import { type AxisPoint, EMPTY_CURSOR, type ProgressCursor } from '../../../server/progress';
import { isEntityOpened } from '../../../server/sitemap';
import { buildTypeGroups, type EntityView } from '../../../server/views';
import { type Locale, t, tf } from '../../lib/chrome';
import { axisToFinish, loadFiche } from '../../lib/fiche';
import { type FicheTab, ficheTabs, findTab, tabFallback } from '../../lib/fiche-tabs';
import { pageHeading } from '../../lib/heading';
import { hueStyle, pageHue } from '../../lib/hue';
import { largeName } from '../../lib/native-name';
import { buildNav } from '../../lib/nav';
import { axisOf, readHere } from '../../lib/read-mark';
import { readReader } from '../../lib/reader';
import { pathOf, SCOPE_PATTERN } from '../../lib/scope';
import { canonicalUrl, pageMetadata, sectionDescription } from '../../lib/seo';
import { isSlug } from '../../lib/slug';
import { Overview, TabBody } from './FicheSections';
import { Hero } from './Hero';
import { Infobox } from './Infobox';
import { PageImages } from './PageImages';
import { PosBar } from './PosBar';

/** What a page nothing dates says it waits for: one medium, or both. */
const UNDATED_LEAD = {
  manga: 'gatedUndatedChapter',
  anime: 'gatedUndatedEpisode',
  both: 'gatedUndated',
} as const;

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

/**
 * The address segment of every listed type, whatever the position: an
 * arc's tab named after a type the reader has not reached is still a tab
 * of that page, never a 404.
 */
async function typeSegments(locale: Locale): Promise<ReadonlySet<string>> {
  const { groups } = await buildTypeGroups(locale, EMPTY_CURSOR);
  return new Set(groups.flatMap((group) => group.types.map((type) => type.urlSegment)));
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
  const title = pageHeading(view, reader.locale);
  const name = title === null
    ? view.name
    : tf(reader.locale, 'labelled', { label: title, value: view.name });
  return pageMetadata(tabLabel === null ? name : `${name}, ${tabLabel}`, {
    description: sectionDescription(view, tabLabel, reader.locale),
    canonical: canonicalUrl(pathOf(view, section)),
    indexable: section === '' && view.kind === 'entity'
      && await isEntityOpened(view.type, view.slug),
  });
}

function Tabs({ view, tabs, current, scope, locale }: {
  readonly view: EntityView;
  readonly tabs: readonly FicheTab[];
  readonly current: string;
  readonly scope: string | null;
  readonly locale: Locale;
}): ReactElement {
  return (
    <nav className='stabs' aria-label={t(locale, 'tabsLabel')}>
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={pathOf(view, tab.id, scope)}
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

/** Up to where a page is shown to a reader who has given no position: in one medium, or in both. */
function drawnLead(drawnAt: AxisPoint, both: ProgressCursor | null, locale: Locale): string {
  if (both !== null && both.manga !== null && both.anime !== null) {
    return tf(locale, 'firstSightBoth', { ch: both.manga, ep: both.anime });
  }
  return tf(locale, drawnAt.axis === 'manga' ? 'firstSightChapter' : 'firstSightEpisode', {
    n: drawnAt.n,
  });
}

export async function Fiche({ params, section, search }: {
  readonly params: FicheParams;
  readonly section: string;
  readonly search: SearchParams;
}): Promise<ReactElement> {
  const scope = scopeOf(search);
  const loaded = await load(params.type, params.slug, scope);
  if (loaded === null) notFound();
  const { view, reader, drawnAt, drawnBoth, cursor, unpositioned } = loaded;
  const { locale } = reader;
  // A type named by its id (`/character/…`) or an old slug answers at its canonical address.
  if (params.type !== view.urlSegment || params.slug !== view.slug) {
    permanentRedirect(pathOf(view, section, scope));
  }

  const nav = await buildNav(reader);
  const sectionLabel =
    nav.flatMap((group) => group.items).find((item) => item.href === `/${view.urlSegment}`)?.label
      ?? view.typeLabel;
  const heading = pageHeading(view, locale);
  const image = view.kind === 'entity' ? view.image : null;
  const hue = pageHue(view.type, view.slug, image?.hue ?? null);
  const native = view.kind === 'entity' && view.original !== null ? view.original.ja : null;
  // A chapter is known by its title; its number says where it stands.
  const head = (
    <Hero
      hue={hue}
      title={view.name}
      large={largeName(native)}
      image={image}
      crumb={
        <nav className='crumb' aria-label={t(locale, 'railLabel')}>
          <Link href={`/${view.urlSegment}`}>{sectionLabel}</Link>
        </nav>
      }
    >
      {heading === null ? null : <p className='ttl'>{heading}</p>}
      {view.kind === 'entity' && view.original !== null
        ? (
          <p className='orig'>
            <span className='jp' lang='ja'>{view.original.ja}</span>
            {view.original.latn === null ? null : <span lang='ja-Latn'>{view.original.latn}</span>}
          </p>
        )
        : null}
    </Hero>
  );

  if (view.kind === 'gated') {
    // The reader has not met this page: every tab of it opens the overview, which says so.
    if (section !== '') {
      if (tabFallback(section, await typeSegments(locale)) === null) notFound();
      redirect(pathOf(view, '', scope));
    }
    return (
      <>
        {head}
        <PosBar
          locale={locale}
          lead={t(locale, view.undated ? 'gatedUndatedTitle' : 'gatedTitle')}
          more={view.undated
            // The base holds chapters and episodes: the extent is never empty there.
            ? tf(locale, UNDATED_LEAD[axisToFinish(reader) ?? 'both'], {
              ch: reader.extent.manga ?? '',
              ep: reader.extent.anime ?? '',
            })
            // A manga reader said no episode: none is assumed seen (`gateCursor`).
            : axisOf(view.type) === 'anime' && reader.cursor.anime === null
            ? t(locale, 'gatedNoAnime')
            : tf(locale, 'gatedLead', { name: view.name })}
          extent={reader.extent}
          position={reader.cursor}
          mark={readHere(view.type, view.number, reader.cursor)}
          openAt={view.undated ? axisToFinish(reader) : null}
        />
      </>
    );
  }

  const tabs = ficheTabs(view, locale);
  const tab = findTab(tabs, section);
  if (tab === null) {
    const fallback = tabFallback(section, await typeSegments(locale));
    if (fallback === null) notFound();
    const to = pathOf(view, fallback.to, scope);
    if (fallback.permanent) permanentRedirect(to);
    redirect(to);
  }
  const overview = section === '';
  return (
    <>
      {head}
      {/* A page nothing dates has no point to stop at: no bar. */}
      {unpositioned && drawnAt !== null && drawnAt !== 'undated'
        ? (
          <PosBar
            locale={locale}
            lead={drawnLead(drawnAt, drawnBoth, locale)}
            more={t(locale, 'firstSightMore')}
            extent={reader.extent}
            position={reader.cursor}
            mark={readHere(view.type, view.sequence?.number ?? null, reader.cursor)}
          />
        )
        : null}
      <Tabs view={view} tabs={tabs} current={section} scope={scope} locale={locale} />
      <div className={overview ? 'art hue' : 'art solo hue'} style={hueStyle(hue)}>
        {overview ? <Infobox view={view} locale={locale} /> : null}
        <article className='body'>
          {overview
            ? (
              <Overview
                view={view}
                locale={locale}
                tabs={tabs}
                position={reader.cursor}
                scope={scope}
              />
            )
            : <TabBody view={view} locale={locale} tab={tab} cursor={cursor} />}
        </article>
      </div>
      {overview ? <PageImages images={view.images} pageId={view.id} locale={locale} /> : null}
    </>
  );
}
