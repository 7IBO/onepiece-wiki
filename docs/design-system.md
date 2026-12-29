# Design system of the public site

The tokens, components and motion rules of `apps/web` (ADR-141). The
values live in `apps/web/src/app/globals.css`; this file says what each
one is for. The direction comes from the canvas « OnePiece.wiki,
refonte » (https://claude.ai/artifact/QtfEamJjNMgezNVMN2jbnB, 16/12 to
26/12); what Thibault refused is in `docs/VISION.md` §4.

## Colour

One dark theme. A colour has one meaning and keeps it.

| Token                | Value                     | Use                                                    |
| -------------------- | ------------------------- | ------------------------------------------------------ |
| `bg`, `bg-2`, `bg-3` | #0e0e0f, #161618, #1d1d20 | page, raised surface (box, tiles), field and thumbnail |
| `hover`, `active`    | #232327, #2a2a2f          | a row or a button under the pointer, the current item  |
| `line`, `line-2`     | #242428, #34343a          | hairlines between rows, the edge of a control          |
| `fg`, `fg-2`, `fg-3` | #f3f1ec, #b3b0a8, #8e8b84 | text, second line, labels and notes                    |
| `straw`              | #f0c44c                   | the reader's position, and nothing else                |
| `blue`               | #52a8ff                   | the keyboard focus ring                                |
| `amber`              | #ffb224                   | a value someone flagged as wrong                       |
| `red`                | #ff8f93                   | an error                                               |
| `paper`, `ink`       | #ede3cb, #241c14          | a wanted poster drawn by the site (bounties, step 2)   |

No gradient between hues, no glow, no glass, no colour per entity or per
saga.

## Type

Instrument Sans (SIL OFL, `public/fonts/`), one variable family:

| Class   | Size (phone) | Weight, width       | Use                                           |
| ------- | ------------ | ------------------- | --------------------------------------------- |
| `.h1`   | 40 px (32)   | 700, condensed 75 % | a page's name; the home's stays 40 on a phone |
| `.ttl`  | 20 px        | 500                 | a numbered page's name, under its number      |
| `.h2`   | 22 px        | 600                 | a section                                     |
| `.h3`   | 17 px        | 600                 | a heading inside a text                       |
| `.lead` | 17 px        | 400, `fg-2`         | the line under a title                        |
| body    | 16 px        | 400                 | text and row names                            |
| second  | 14 px        | 400–500             | second lines, tabs, rail, notes               |

Nothing a reader reads goes under 14 px on a phone (13 px only for a
count in a pill). Japanese names use the system's Japanese face
(`.jp`). Figures are tabular wherever they line up.

## Seen at full size

`/design` draws the tokens and the site's own components. No menu leads
there and it answers `noindex`; a component that changes changes there
too.

## Space and shape

- A 4 px grid: 8, 12, 16, 24, 32, 40, 56 px between things.
- Radii 6, 8, 12, 16 px; a box inside a box takes the next radius down.
  One contour per control.
- Header 64 px; rail 240 px, folded into the menu under 1200 px; page
  1120 px at most, centred past 1440 px; the box 300 px beside the
  text, under it below 960 px.
- Targets 32 px with a pointer, 44 px on a phone.

## Components

| Component      | Where                              | Rule                                                                                                                                                                                                                                                                                                                      |
| -------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header         | `SiteChrome`                       | wordmark, search field (⌘K), the position button                                                                                                                                                                                                                                                                          |
| Rail           | `SiteChrome` (`Rail`), `MenuSheet` | Accueil, then « Univers », « Histoire », « Le wiki », the language switch held at its foot, in view without scrolling                                                                                                                                                                                                     |
| Palette        | `SearchPalette`                    | results as you type, grouped by type; full screen on a phone; the matched letters underlined in `fg-3`                                                                                                                                                                                                                    |
| Position sheet | `PositionSheet`                    | manga or anime, a number, its arc; a bottom sheet on a phone                                                                                                                                                                                                                                                              |
| Position bar   | `PosBar`                           | on a page without a position, or past it: what is shown and how to move; on a chapter or an episode, « J’ai lu ce chapitre » first                                                                                                                                                                                        |
| Tabs           | `Fiche` (`.stabs`)                 | underlined, a count in a pill when the tab lists things                                                                                                                                                                                                                                                                   |
| Box            | `Infobox`                          | image (when shown) with its credit (i); where the page sits, with its rank; dated rows; what it holds, with its span (« du ch. 69 au ch. 95 »); « Proposer une correction »                                                                                                                                               |
| Value          | `ValueDetail`                      | dotted when checked, dashed when not, amber when flagged; detail on hover or tap                                                                                                                                                                                                                                          |
| Row            | `Row`                              | two lines (name, then role); chapter or episode on the right, under the name on a phone; 44 px thumbnail                                                                                                                                                                                                                  |
| Number strip   | `Nums`                             | an arc's or a volume's chapters, a window of 24 around the page's own; past 60 numbers, plain links drawn from their runs (`NumberGrid`)                                                                                                                                                                                  |
| Table          | `.tbl` in `FicheSections`          | a value's history: value, since, until (when one ends)                                                                                                                                                                                                                                                                    |
| Tiles          | home                               | the sections, with their page count                                                                                                                                                                                                                                                                                       |
| Route          | home                               | the sagas up to the reader's position, the rest one unnamed stretch                                                                                                                                                                                                                                                       |
| Chronology     | `/chronology` (`.arcs`, `.trk`)    | one line through every arc, each saga a quiet 14 px label above its arcs; a dot per arc, the reader's own in straw; a bar on the scale 1 to the position; on a phone, the bar under the name and 44 px targets                                                                                                            |
| Link map       | `LinksTab` (`.lmap`, `.nd`)        | the page in the middle, up to twelve neighbours around it on even rows, each under the relation that leads there; solid lines to them, dashed between two of them; beside the list from 900 px of content, over it from 600, left out below; hidden from screen readers, which get the list and the dashed links in words |
| Segmented      | `.seg`                             | two to four choices side by side, buttons or links; the current one on `--color-active`                                                                                                                                                                                                                                   |

## Motion

- Motion answers a gesture: a colour on hover (150 ms), a sheet or the
  palette opening (200 ms), one easing (`--ease-out`).
- Nothing moves as a page opens, no page transition, no loop. One
  exception (settled on 29/12, Thibault can reopen it): the loading line
  (`.lline`), 2 px in `fg-3`, which shows after 300 ms while a page or a
  search is on its way and goes with it. It is a wait, not a decoration;
  under `prefers-reduced-motion` it stands still.
- `prefers-reduced-motion` stops every transition.

## States

Each page has its empty, few, many, incomplete and error state drawn
with these pieces; the grid of pages × states is `docs/design.md`.
