import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactElement } from 'react';
import {
  buildChronology,
  type ChronologyArcView,
  type ChronologyAxis,
  type ChronologySpan,
} from '../../../server/chronology';
import { PosBar } from '../../components/wiki/PosBar';
import { type Locale, t, tf } from '../../lib/chrome';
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

function spanText(span: ChronologySpan, axis: ChronologyAxis, locale: Locale): string {
  if (span.to === null || span.to === span.from) {
    return tf(locale, axis === 'manga' ? 'chapterShort' : 'episodeShort', { n: span.from });
  }
  return tf(locale, axis === 'manga' ? 'spanChapters' : 'spanEpisodes', {
    from: span.from,
    to: span.to,
  });
}

/** « ch. 1 à 7 · ép. 1 à 4 », or « depuis le ch. 909 · ép. 890 » for the arc under way. */
function Spans(
  { arc, axis, locale }: {
    readonly arc: ChronologyArcView;
    readonly axis: ChronologyAxis;
    readonly locale: Locale;
  },
): ReactElement {
  const other: ChronologyAxis = axis === 'manga' ? 'anime' : 'manga';
  const main = arc.main.to === null
    ? tf(locale, axis === 'manga' ? 'sinceChapter' : 'sinceEpisode', { n: arc.main.from })
    : spanText(arc.main, axis, locale);
  return (
    <span className='rg'>
      <span className='cx'>{main}</span>
      {arc.other === null ? null : (
        <>
          <span className='sep' aria-hidden='true'>·</span>
          <span className='cx'>{spanText(arc.other, other, locale)}</span>
        </>
      )}
      {arc.here ? <span className='me'>{t(locale, 'chronoHere')}</span> : null}
    </span>
  );
}

/** Round marks on the scale: the first, a few even steps, the last, never two touching. */
function marks(scale: number): readonly number[] {
  const steps = [10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const step = steps.find((candidate) => scale / candidate <= 5) ?? 1000;
  const out = [1];
  for (let n = step; scale - n >= step * 0.8; n += step) out.push(n);
  if (scale > 1) out.push(scale);
  return out;
}

function percent(n: number): string {
  return `${Math.round(n * 10000) / 100}%`;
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
      <header className='ahead chead'>
        <div>
          <h1 className='h1'>{t(locale, 'chronology')}</h1>
          <p className='lead'>{lead}</p>
        </div>
        {view.axes.length < 2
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
      </header>

      {reader.positioned ? null : (
        <PosBar
          locale={locale}
          lead={null}
          more={t(locale, 'chronoMore')}
          extent={reader.extent}
          position={reader.cursor}
          mark={null}
        />
      )}

      {view.sagas.length === 0
        ? <p className='empty'>{t(locale, 'chronoEmpty')}</p>
        : (
          <div className='chrono'>
            <div className='chs' aria-hidden='true'>
              <span>{t(locale, 'chronoColArc')}</span>
              <span>{t(locale, axis === 'manga' ? 'chronoColSpan' : 'chronoColSpanAnime')}</span>
              <span className='sc'>
                {marks(scale).map((n) => (
                  <span key={n} style={{ left: percent(n === 1 ? 0 : n / scale) }}>{n}</span>
                ))}
              </span>
            </div>
            {view.sagas.map((saga) => (
              <section key={saga.id} className='chg' aria-labelledby={saga.id.replace(':', '-')}>
                <h2 id={saga.id.replace(':', '-')} className='h2'>
                  {saga.href === null ? saga.name : <Link href={saga.href}>{saga.name}</Link>}
                </h2>
                <ol className='arcs'>
                  {saga.arcs.map((arc) => {
                    const to = arc.main.to ?? position ?? arc.main.from;
                    return (
                      <li
                        key={arc.id}
                        className={arc.here ? 'now' : undefined}
                        aria-current={arc.here ? 'location' : undefined}
                      >
                        <Link className='t' href={arc.href}>{arc.name}</Link>
                        <Spans arc={arc} axis={axis} locale={locale} />
                        <span className='trk' aria-hidden='true'>
                          <i
                            style={{
                              left: percent((arc.main.from - 1) / scale),
                              width: percent((to - arc.main.from + 1) / scale),
                            }}
                          />
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
            {position === null ? null : (
              <p className='cend'>
                {tf(locale, axis === 'manga' ? 'chronoAfterChapter' : 'chronoAfterEpisode', {
                  n: position,
                })}
              </p>
            )}
          </div>
        )}
      {axis === 'anime' ? <p className='note cnote'>{t(locale, 'chronoAnimeOnly')}</p> : null}
    </>
  );
}
