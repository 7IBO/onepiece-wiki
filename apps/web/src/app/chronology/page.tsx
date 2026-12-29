import type { Metadata } from 'next';
import Link from 'next/link';
import { Fragment, type ReactElement } from 'react';
import {
  buildChronology,
  type ChronologyArcView,
  type ChronologyAxis,
} from '../../../server/chronology';
import { Hero } from '../../components/wiki/Hero';
import { PosBar } from '../../components/wiki/PosBar';
import { type Locale, t, tf } from '../../lib/chrome';
import { barOf, markAt, percent, scaleMarks } from '../../lib/chronology-scale';
import { spanPieces } from '../../lib/chronology-text';
import { sectionGlyph } from '../../lib/featured';
import { progressPicker } from '../../lib/nav';
import { readReader } from '../../lib/reader';
import { canonicalUrl, pageMetadata } from '../../lib/seo';

type Props = {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
};

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readReader();
  return pageMetadata(t(locale, 'chronology'), {
    description: t(locale, 'seoChronology'),
    canonical: canonicalUrl('/chronology'),
    indexable: true,
  });
}

/** « ch. 1 to 7 · ep. 1 to 3 », or « since ch. 909 and ep. 890 » for an arc not over. */
function Spans(
  { arc, axis, locale }: {
    readonly arc: ChronologyArcView;
    readonly axis: ChronologyAxis;
    readonly locale: Locale;
  },
): ReactElement {
  const pieces = spanPieces(locale, axis, arc.main, arc.other);
  return (
    <span className='rg'>
      {pieces.map((piece, index) => (
        <Fragment key={piece}>
          {index === 0 ? null : <span className='sep' aria-hidden='true'>·</span>}
          <span className='cx'>{piece}</span>
        </Fragment>
      ))}
      {arc.here
        ? (
          <>
            {' '}
            <span className='me'>{t(locale, 'chronoHere')}</span>
          </>
        )
        : null}
    </span>
  );
}

/** Up to date, the last one out; else, that nothing past it is shown. */
function endNote(
  axis: ChronologyAxis,
  latest: boolean,
): 'chronoLatestChapter' | 'chronoLatestEpisode' | 'chronoAfterChapter' | 'chronoAfterEpisode' {
  if (latest) return axis === 'manga' ? 'chronoLatestChapter' : 'chronoLatestEpisode';
  return axis === 'manga' ? 'chronoAfterChapter' : 'chronoAfterEpisode';
}

export default async function ChronologyPage({ searchParams }: Props): Promise<ReactElement> {
  const reader = await readReader();
  const { locale } = reader;
  const raw = (await searchParams)['axis'];
  const view = await buildChronology(
    await progressPicker(locale),
    reader,
    typeof raw === 'string' ? raw : null,
  );
  const { axis, position, scale } = view;
  const lead = position === null
    ? t(locale, 'chronoLeadAll')
    : t(locale, axis === 'manga' ? 'chronoLeadManga' : 'chronoLeadAnime');
  return (
    <>
      <Hero hue={95} title={t(locale, 'chronology')} large={sectionGlyph('/chronology')}>
        <p className='lead'>{lead}</p>
        {axis === 'anime' ? <p className='lead'>{t(locale, 'chronoAnimeOnly')}</p> : null}
        {view.axes.length < 2 || view.sagas.length === 0
          ? null
          : (
            <div className='seg' role='group' aria-label={t(locale, 'chronoAxis')}>
              {view.axes.map((entry) => (
                <Link
                  key={entry}
                  href={`/chronology?axis=${entry}`}
                  aria-current={entry === axis ? 'true' : undefined}
                  replace
                  scroll={false}
                >
                  {t(locale, entry)}
                </Link>
              ))}
            </div>
          )}
      </Hero>

      {reader.positioned && view.sagas.length > 0 ? null : (
        <PosBar
          locale={locale}
          lead={view.sagas.length === 0 ? t(locale, 'chronoEmpty') : null}
          more={t(locale, 'chronoMore')}
          extent={reader.extent}
          position={reader.cursor}
          mark={null}
        />
      )}

      {view.sagas.length === 0
        ? null
        : (
          <div className='chrono'>
            <div className='chs' aria-hidden='true'>
              <span>{t(locale, 'chronoColArc')}</span>
              <span>
                {t(
                  locale,
                  axis === 'manga'
                    ? (view.showsOther ? 'chronoColSpan' : 'chronoColChapters')
                    : (view.showsOther ? 'chronoColSpanAnime' : 'chronoColEpisodes'),
                )}
              </span>
              <span className='sc'>
                {scaleMarks(scale).map((n) => (
                  <span key={n} style={{ left: percent(markAt(n, scale)) }}>{n}</span>
                ))}
              </span>
            </div>
            {view.sagas.map((saga) => (
              <section key={saga.id} className='chg' aria-labelledby={saga.id.replace(':', '-')}>
                <h2 id={saga.id.replace(':', '-')} className='sgh'>
                  {saga.href === null ? saga.name : <Link href={saga.href}>{saga.name}</Link>}
                </h2>
                <ol className='arcs'>
                  {saga.arcs.map((arc) => {
                    const bar = barOf(arc.main.from, arc.main.to ?? position ?? scale, scale);
                    return (
                      <li
                        key={arc.id}
                        className={arc.here ? 'now' : undefined}
                        aria-current={arc.here ? 'location' : undefined}
                      >
                        <Link className='t' href={arc.href}>{arc.name}</Link>
                        <Spans arc={arc} axis={axis} locale={locale} />
                        <span className='trk' aria-hidden='true'>
                          <i style={{ left: percent(bar.left), width: percent(bar.width) }} />
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
            {position === null ? null : (
              <p className='cend'>
                {tf(locale, endNote(axis, position === reader.extent[axis]), { n: position })}
              </p>
            )}
          </div>
        )}
    </>
  );
}
