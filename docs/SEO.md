# SEO — what search engines read

Written 2026-12-09 (THI-2477, ADR-134). The common rules are the kit's
(`socle:rules`, topic SEO); this file says where each item lives in
this app, what is kept out on purpose, and the journal of SEO changes.

## Where each item is written

| Item                                              | Where                                                                                                                               |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Title                                             | each route's `head` in `apps/web/src/routes/`                                                                                       |
| Description                                       | `apps/web/src/lib/seo.ts`, built in the route's loader from the view model the page renders; texts in `lib/chrome.ts` (`seo*` keys) |
| Canonical                                         | `apps/web/src/lib/seo.ts` (`SITE_ORIGIN`, `canonicalUrl`)                                                                           |
| hreflang                                          | none: one address serves both languages by cookie                                                                                   |
| noindex, and pages kept out                       | below                                                                                                                               |
| Structured data (JSON-LD)                         | none yet (ROADMAP Phase 6.5)                                                                                                        |
| Sitemap                                           | `apps/web/server/sitemap.ts`, served by `src/routes/sitemap[.]xml.ts`                                                               |
| robots.txt                                        | `apps/web/server/sitemap.ts` (`renderRobots`), served by `src/routes/robots[.]txt.ts`                                               |
| Share card (1200 × 630)                           | none yet (ROADMAP Phase 6.5)                                                                                                        |
| Redirects of old addresses                        | `src/routes/e.$type.$slug.tsx`, `src/routes/t.$type.tsx` (301)                                                                      |
| The check that every public address still answers | none yet                                                                                                                            |

## What a page carries

- **Description**, under 160 characters, in the reader's language. An
  entity: `Name (Type, One Piece).` then the facts of its infobox in
  page order, its relation rows, its first appearance; a row that only
  repeats the name is left out. A sub-page puts its section first. A
  listing: its label and its count. The description is built from the
  already gated view model, so it never says more than the page shows
  to the same visitor; a robot carries no progress cookie and sees the
  whole corpus, like any first visit.
- **Canonical**: `https://onepiece.wiki` plus the path on the type's
  `url_segment` (`/characters/monkey-d-luffy`), without the query
  string: `?scope=` variants and the type-id form (`/character/…`)
  point to it.

## Kept out on purpose

| Address                                          | How                                             | Why                                                                          |
| ------------------------------------------------ | ----------------------------------------------- | ---------------------------------------------------------------------------- |
| `/search`                                        | `Disallow` in robots.txt, and `noindex, follow` | a results page is a variant of the corpus                                    |
| `/_serverFn/`                                    | `Disallow`                                      | the data calls of the pages, not pages                                       |
| entity sub-pages (`/{segment}/{slug}/{section}`) | out of the sitemap, still indexable             | reached from their overview; listing them would multiply the sitemap by five |

## The sitemap opens in steps

Home and every listing are listed from the start. Entity pages are
offered from `SITEMAP_OPENING.start`, `SITEMAP_OPENING.perDay` more each
day (UTC), the most linked-to first. No `lastmod`: the corpus does not
date a page's last change.

## Journal

One line per SEO change: date, variable, before → after. One variable
per release.

| Date       | Variable                                                                                                                                                        | Before → after          |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 2026-12-09 | First SEO release (THI-2477): robots.txt, sitemap opened from 2026-12-15 at 250 entity pages a day, a description and a canonical per page, `noindex` on search | none → as written above |
