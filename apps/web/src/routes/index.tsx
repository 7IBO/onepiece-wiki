/**
 * Home — `design/v2/Accueil.dc.html`, reproduced.
 *
 * The earlier version of this file was NOT that plate. It respected
 * the spoiler rules and invented its own layout: a bordered panel
 * inside the 1200px reading column, all-caps display headings, two
 * full-width axis bars, a five-column plate wall. The plate is a
 * FULL-BLEED 380px hero over a layered colour field, a 320px reading
 * card floating at its right, then a 12-column grid — 8/4 for
 * « ce que tu viens de croiser » beside the releases, 12 for the
 * explore row, and the full 12 for the contribution panel (the
 * community panel is withheld for now).
 * Every measure below comes from the plate.
 *
 * ## Two states
 *
 * A reader who has declared nothing is PROTECTED, not exposed:
 * `isSourceVisible` answers true for an axis with no cursor, which is
 * right for "this value carries no `since`" and wrong for a landing
 * page. The unset hero keeps the plate's geometry exactly and swaps
 * its content for the ask; the release rows keep their dates and
 * withhold every title.
 *
 * ## The counting rule
 *
 * "5 members hidden by your progression" is itself a spoiler. Never
 * count what is withheld. But "chapter 1044 of 1145" is not — the
 * existence and numbering of published works is public. Counting
 * WORKS is safe; counting FACTS ABOUT THEM is not.
 *
 * ## Where this plate is not followed, and why
 *
 * The community panel's three forum rows are absent. Forum and quiz
 * exist in the plate and in nothing else — no entity type, no schema,
 * no ADR — and putting invented thread titles on screen is the one
 * thing this project cannot afford. The block keeps its column span,
 * its panel, its "Bientôt" chip and its footnote; only fabricated
 * rows are missing.
 */
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { type ReactElement, useEffect } from 'react';
import { fetchHome } from '../api';
import { Contribute } from '../components/home/Bottom';
import { Crossed } from '../components/home/Crossed';
import { Explore } from '../components/home/Explore';
import { Hero } from '../components/home/Hero';
import { Releases } from '../components/home/Releases';
import { resyncOnce } from '../lib/chrome-sync';
import { canonicalUrl, homeDescription, seoHead } from '../lib/seo';

export const Route = createFileRoute('/')({
  // A document render may be shared by the CDN, so it can come back
  // without counts (ADR-135); the browser's own fetch never does.
  loader: async ({ context }) => ({
    ...await fetchHome({ data: { locale: context.locale, forDocument: import.meta.env.SSR } }),
    seo: {
      description: homeDescription(context.locale),
      canonical: canonicalUrl('/'),
      indexable: true,
    },
  }),
  head: ({ loaderData }) => {
    const seo = seoHead(loaderData?.seo);
    return { meta: [...seo.meta], links: [...seo.links] };
  },
  component: HomePage,
});

function HomePage(): ReactElement {
  const view = Route.useLoaderData();
  const router = useRouter();
  const countsWithheld = view.totalEntities === null;
  useEffect(() => {
    if (countsWithheld) resyncOnce(() => router.invalidate());
  }, [countsWithheld, router]);
  const reading = view.reading;
  return (
    <>
      <Hero
        axes={reading?.axes ?? []}
        primary={reading?.primary ?? null}
        cursor={view.cursor}
      />
      {/* The plate's body: 12 columns, 12px gutters, 26/40/44 padding. */}
      <div className='mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-3 px-5 pb-11 pt-6.5 lg:grid-cols-12 lg:px-10'>
        <Crossed items={view.crossed} span={view.crossedSpan} />
        <Releases items={view.releases} alone={view.crossed.length === 0} />
        {view.groups.length > 0 ? <Explore groups={view.groups} /> : null}
        {
          /* Le panneau communaute est retire pour l'instant (demande du
            mainteneur). Un panneau qui disparait ELARGIT son voisin, il
            ne laisse pas un trou : `Contribute` prend la ligne entiere,
            comme `Releases` le fait quand `Crossed` est absent. */
        }
        <Contribute total={view.totalEntities} groups={view.groups} />
      </div>
    </>
  );
}
