# SEO: what search engines read

Written 2026-12-09 (ADR-138). The common rules are the kit's
(`socle:rules`, topic SEO); this file says where each item lives in
this app, what is kept out on purpose, the gaps to the rules, and the
journal of SEO changes.

## Where each item is written

| Item                                              | Where                                                                                                                                                                 |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title                                             | each page's `generateMetadata` in `apps/web/src/app/`, through `pageMetadata` (`src/lib/seo.ts`)                                                                      |
| Description                                       | `apps/web/src/lib/seo.ts`, called in `generateMetadata`; texts in `lib/chrome.ts` (`seo*` keys)                                                                       |
| Canonical                                         | `apps/web/src/lib/seo.ts` (`SITE_ORIGIN`, `canonicalUrl`)                                                                                                             |
| noindex                                           | `pageMetadata` in `lib/seo.ts`; which entity is open comes from `isEntityOpened` (`server/sitemap.ts`), read in `ficheMetadata`                                       |
| hreflang                                          | none (gap below)                                                                                                                                                      |
| Structured data (JSON-LD)                         | none yet (ROADMAP Phase 6.5)                                                                                                                                          |
| Sitemap                                           | `apps/web/server/sitemap.ts`, served by `src/app/sitemap.xml/route.ts`                                                                                                |
| robots.txt                                        | `renderRobots` in `server/sitemap.ts`, served by `src/app/robots.txt/route.ts`; three groups: everyone, AI training robots (slowed), SEO tools and scrapers (refused) |
| Share card (1200 × 630)                           | none yet (ROADMAP Phase 6.5)                                                                                                                                          |
| Redirects of old addresses                        | `redirects()` in `apps/web/next.config.ts` (308, permanent)                                                                                                           |
| The check that every public address still answers | none yet                                                                                                                                                              |

## What a page carries

- **Description**, under 160 characters, in the reader's language.
  An entity: `Name (Type, One Piece):` then a sentence on what the page
  holds. It names **no fact** of the corpus: a search result is read by
  someone who has set no progress, and a status, a bounty or a second
  identity would spoil them. A sub-page puts its section first. A
  listing: its label and its count.
- **Canonical**: `https://onepiece.wiki` plus the path on the type's
  `url_segment` (`/characters/monkey-d-luffy`), without the query
  string: `?scope=` variants and the type-id form (`/character/…`)
  point to it.

## Kept out on purpose

| Address                                          | How                                                           | Why                                            |
| ------------------------------------------------ | ------------------------------------------------------------- | ---------------------------------------------- |
| `/search`                                        | `noindex, follow` (left open in robots.txt so robots read it) | a results page is a variant of the corpus      |
| `/api/`                                          | `Disallow`                                                    | the data calls of the pages, not pages         |
| entity sub-pages (`/{segment}/{slug}/{section}`) | `noindex, follow`, out of the sitemap                         | they repeat their overview's facts             |
| an entity not yet opened                         | `noindex, follow`, out of the sitemap                         | opening in steps, below                        |
| types with `public_listing: false`               | out of the sitemap, never opened                              | not shown on the home page or in search either |

## Opening in steps

Until launch the whole site answers `X-Robots-Tag: noindex, nofollow`
(`docs/DEPLOYMENT.md` § 5): `SITEMAP_OPENING.start` is `null`,
`/sitemap.xml` answers 404 and `robots.txt` names no sitemap. On launch
day the start takes that date.

Home and every public listing are open from the start. Entity
overviews open from `SITEMAP_OPENING.start`, `SITEMAP_OPENING.perDay`
more each day (UTC), in the order of `rankEntries`: by type tier, then
by authored edges pointing at the page. Until a page is opened it is
out of the sitemap and answers `noindex, follow`. Both follow the date,
with no deployment. No `lastmod`: the corpus does not date a page's
last change.

## Gaps to the rules, dated

- 2026-12-09: no `hreflang`. One address serves English or French by
  cookie and `Accept-Language`; Googlebot reads English, so the French
  texts are not indexed. Closing it needs an address per language.
- 2026-12-09: no share card, no JSON-LD, no address check in CI.

## Journal

One line per SEO change: date, variable, before → after. One variable
per release.

| Date       | Variable                                                                                                                                                                | Before → after                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 2026-12-09 | First SEO release: robots.txt, sitemap and opening from 2026-12-15 at 250 entity pages a day, a description and a canonical per page, `noindex` on search and sub-pages | none (robots.txt and sitemap answered 500) → as written above              |
| 2026-12-10 | `SITEMAP_OPENING.start`, while the site is closed until launch                                                                                                          | 2026-12-15 → `null` (no sitemap, robots.txt names none)                    |
| 2026-12-29 | Groups of robots.txt, while the site is closed                                                                                                                          | everyone alike → AI training robots slowed, SEO tools and scrapers refused |
