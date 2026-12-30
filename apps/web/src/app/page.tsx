import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactElement } from 'react';
import { getCatalogue } from '../../server/catalogue';
import { homeImage } from '../../server/images';
import { buildHomeView, type ProgressPickerView } from '../../server/views';
import { Hero } from '../components/wiki/Hero';
import { HomeActions } from '../components/wiki/HomeActions';
import { Row, RowList, Section } from '../components/wiki/Rows';
import { SectionTiles } from '../components/wiki/SectionTiles';
import { arcAt } from '../lib/arcs';
import { type Locale, t, tf } from '../lib/chrome';
import { featuredSections } from '../lib/featured';
import { hueStyle } from '../lib/hue';
import { buildNav, progressPicker } from '../lib/nav';
import { type Axis, leadingAxis } from '../lib/position';
import { readReader } from '../lib/reader';
import { canonicalUrl, homeDescription, pageMetadata } from '../lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  return pageMetadata(t(locale, 'homeTitle'), {
    description: homeDescription(locale),
    canonical: canonicalUrl('/'),
    indexable: true,
  });
}

type Stretch = {
  readonly name: string;
  readonly from: number;
  readonly to: number;
  readonly current: boolean;
};

/**
 * The reader's road: each saga they have entered, its span on their
 * axis, the current one cut at their position. What lies past it is one
 * unnamed stretch: a saga's name would tell what comes.
 */
function road(
  picker: ProgressPickerView,
  axis: Axis,
  at: number,
  last: number | null,
): { readonly stretches: readonly Stretch[]; readonly rest: number; } {
  const stretches: Stretch[] = [];
  for (const saga of picker.sagas) {
    const spans = saga.arcs.map((arc) => arc.range[axis]).filter((span) => span !== null);
    if (spans.length === 0) continue;
    const from = Math.min(...spans.map((span) => span[0]));
    const to = Math.max(...spans.map((span) => span[1]));
    if (from > at) break;
    stretches.push({ name: saga.name, from, to: Math.min(to, at), current: to >= at });
  }
  return { stretches, rest: last === null ? 0 : Math.max(0, last - at) };
}

function Road({ picker, axis, at, last, locale }: {
  readonly picker: ProgressPickerView;
  readonly axis: Axis;
  readonly at: number;
  readonly last: number | null;
  readonly locale: Locale;
}): ReactElement | null {
  const { stretches, rest } = road(picker, axis, at, last);
  if (stretches.length === 0) return null;
  const unit = t(locale, axis === 'manga' ? 'unitChapter' : 'unitEpisode');
  const total = stretches.reduce((sum, s) => sum + (s.to - s.from + 1), 0) + rest;
  const done = stretches.reduce((sum, s) => sum + (s.to - s.from + 1), 0);
  return (
    <div className='route' role='img' aria-label={tf(locale, 'roadAria', { unit, n: at })}>
      <div className='bar'>
        {stretches.map((s) => (
          <i
            key={s.name}
            className={s.current ? 'cur' : undefined}
            style={{ flex: s.to - s.from + 1 }}
          />
        ))}
        {rest > 0 ? <i className='fog' style={{ flex: rest }} /> : null}
        <span className='me' style={{ left: `${(done / total) * 100}%` }} />
      </div>
      <p className='lab'>
        {stretches.map((s) => (
          <span key={s.name} className={s.current ? 'cur' : undefined}>
            <b>{s.name}</b> {unit}&nbsp;{s.from} {t(locale, 'roadTo')} {s.to}
          </span>
        ))}
      </p>
    </div>
  );
}

type Step = {
  readonly id: string;
  readonly href: string;
  readonly name: string;
  readonly spans: readonly string[];
};

/** The first arcs of the story, whose names tell a newcomer nothing they would mind knowing. */
const BEGINS = 4;

function firstArcs(picker: ProgressPickerView, locale: Locale): readonly Step[] {
  return picker.sagas.flatMap((saga) => saga.arcs).slice(0, BEGINS).map((arc) => {
    const spans: string[] = [];
    const { manga, anime } = arc.range;
    if (manga !== null) spans.push(tf(locale, 'spanChapters', { from: manga[0], to: manga[1] }));
    if (anime !== null) spans.push(tf(locale, 'spanEpisodes', { from: anime[0], to: anime[1] }));
    return { id: arc.id, href: `/arcs/${arc.id.replace(/^[^:]+:/, '')}`, name: arc.name, spans };
  });
}

export default async function HomePage(): Promise<ReactElement> {
  const reader = await readReader();
  const { locale } = reader;
  const [home, nav, picker] = await Promise.all([
    buildHomeView(locale, reader.gate),
    buildNav(reader),
    progressPicker(locale),
  ]);
  const cover = homeImage(
    await getCatalogue(),
    reader.gate,
    locale,
    (n) => tf(locale, 'volumeTitle', { n }),
  );
  const axis = leadingAxis(reader.cursor);
  const at = axis === null ? null : reader.cursor[axis];
  const arc = axis === null || at === null ? null : arcAt(picker, axis, at);
  const begins = reader.positioned ? [] : firstArcs(picker, locale);
  return (
    <>
      <Hero
        hue={232}
        large='冒険'
        image={cover}
        title={axis === null || at === null
          ? t(locale, 'homeTitle')
          : arc === null
          ? tf(locale, axis === 'manga' ? 'homeAtChapter' : 'homeAtEpisode', { n: at })
          : tf(locale, axis === 'manga' ? 'homeInArcChapter' : 'homeInArcEpisode', {
            arc: arc.name,
            n: at,
          })}
      >
        <p className='lead'>
          {t(locale, axis === null || at === null ? 'homeLead' : 'homeStops')}
        </p>
        <HomeActions locale={locale} cursor={reader.cursor} extent={reader.extent} axis={axis} />
        {axis === null || at === null
          ? null
          : <Road picker={picker} axis={axis} at={at} last={reader.extent[axis]} locale={locale} />}
      </Hero>

      <div className='duo'>
        {home.crossed.length === 0 ? null : (
          <Section title={t(locale, 'homeCrossed')}>
            <RowList>
              {home.crossed.map((item) => (
                <Row
                  key={`${item.sourceType}:${item.slug}`}
                  href={`/${item.urlSegment}/${item.slug}`}
                  name={item.title ?? `${item.typeLabel} ${item.number}`}
                  detail={item.title === null || item.title === `${item.typeLabel} ${item.number}`
                    ? null
                    : `${item.typeLabel} ${item.number}`}
                  image={item.image}
                />
              ))}
            </RowList>
          </Section>
        )}

        {!reader.positioned || home.releases.length === 0 ? null : (
          <Section
            title={t(locale, 'homeReleases')}
            aside={home.releases.some((item) => item.title === null)
              ? <p>{t(locale, 'homeTitlesPast')}</p>
              : undefined}
          >
            <RowList>
              {home.releases.map((item) => {
                const work = item.number === null
                  ? item.typeLabel
                  : `${item.typeLabel} ${item.number}`;
                const detail = [
                  item.title === null || item.title === work ? null : work,
                  item.releasedAt,
                ].filter((part) => part !== null).join(' · ');
                return (
                  <Row
                    key={`${item.sourceType}:${item.slug}`}
                    href={`/${item.urlSegment}/${item.slug}`}
                    name={item.title ?? work}
                    detail={detail === '' ? null : detail}
                  />
                );
              })}
            </RowList>
          </Section>
        )}
      </div>

      <Section title={t(locale, 'homeBrowse')}>
        <SectionTiles sections={featuredSections(nav)} locale={locale} />
      </Section>

      {reader.positioned || begins.length === 0 ? null : (
        <Section
          title={t(locale, 'homeBegins')}
          aside={<Link href='/chronology'>{t(locale, 'homeSeeStory')}</Link>}
        >
          <div className='steps hue' style={hueStyle(232)}>
            {begins.map((step) => (
              <Link key={step.id} href={step.href}>
                <b>{step.name}</b>
                {step.spans.map((span) => <span key={span}>{span}</span>)}
              </Link>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}
