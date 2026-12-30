# Design system of the public site

The tokens, components and motion rules of `apps/web` (ADR-149). The
values live in `apps/web/src/app/tokens.css`; this file says what each
one is for. The direction comes from the plan « OnePiece.wiki : plan de
la v1 » (https://claude.ai/artifact/QifraRHQvzKwKGGDA1JeUr, 29/12); what
Thibault refused is in `docs/VISION.md` §4.

## Colour

One light theme. A colour has one meaning and keeps it.

| Token                   | Value                     | Use                                                   |
| ----------------------- | ------------------------- | ----------------------------------------------------- |
| `bg`, `bg-2`, `bg-3`    | #ffffff, #f0f4f6, #e4ebee | page, field and quiet button, thumbnail               |
| `hover`, `active`       | #e4ebee, #d8e2e7          | a row or a button under the pointer, the current item |
| `line`, `line-2`        | #dce6eb, #bccbd3          | hairlines between rows, the edge of a control         |
| `fg`, `fg-2`, `fg-3`    | #0c2635, #40586a, #4c6472 | text on white and on every hue, second line, labels   |
| `sun`, `sun-2`, `sun-3` | #ffd04a, #fff3cc, #f6c12d | the reader's position, the main action, a bounty      |
| `link`                  | #0a659b                   | a link in a text, the focus ring (ink on a hue)       |
| `amber`                 | #8a5200                   | a value someone flagged as wrong                      |
| `red`                   | #b3261e                   | an error                                              |

### The hue of a page

`.hue` with `--h` (set by `src/lib/hue.ts`) gives four colours whose
lightness and strength never move, so ink reads on all of them
(`hue.test.ts` checks the wheel):

| Role     | Use                                                       |
| -------- | --------------------------------------------------------- |
| `--hero` | the band at the top of a page, the ground of a photograph |
| `--deep` | the large Japanese name, on a band or on a card           |
| `--soft` | the box of facts, a card without an image                 |
| `--edge` | the hairlines of the box, a card under the pointer        |

A person, a crew or an organization takes its hue from its slug, among
nine; any other page takes the hue of its type. A page whose
image shows takes the hue of that image (`image_hue`), under the same gate
as the image: a hue never tells what the reader has not reached.

No gradient, no glow, no glass. One exception: the mask that melts a
portrait into the band at the top of its page.

## Type

Gabarito for names and titles, Figtree for the rest (SIL OFL,
`public/fonts/`), two variable families. Sizes are in `globals.css`: a
page's name is `.h1`, a section `.h2`, the line under a title `.lead`,
the text 16 px, second lines 15 px.

Nothing a reader reads goes under 14 px on a phone (13 px only for a
count in a pill). Japanese names use the system's Japanese face (`.jp`);
drawn large they are decoration, hidden from screen readers, and the
readable name stands beside. Figures are tabular wherever they line up.
A bounty takes its sign before the number, « ฿3 Md », as on the posters:
no system face can be counted on for U+0E3F, so each family has a file of
that one letter, its own B crossed by a bar (`*-berry.woff2`).

## Seen at full size

`/design` draws the tokens and the main components. No menu leads
there and it answers `noindex`; a component that changes changes there
too.

## Space and shape

- A 4 px grid: 8, 12, 16, 24, 32, 40, 56 px between things.
- Radii 8, 12, 16, 20 px; a box inside a box takes the next radius down.
  One contour per control.
- Header 68 px, with five sections beside the wordmark, folded into the
  menu under 1100 px; page 1200 px at most, 1360 from a
  1600 px screen (`--page`); the band runs from edge to
  edge; the box stands beside the text, under it on a phone.
- Targets 44 px.

## Components

| Component      | Where                                | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header         | `SiteChrome`                         | wordmark, five sections (`featured.ts`), search field (⌘K), the position button                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Menu, footer   | `MenuSheet`, `SiteChrome` (`Footer`) | the sections put forward as tiles, then every other; the footer lists them all on every page, with the language switch                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Hero           | `Hero`                               | the band in the page's hue: section, name, Japanese name, and that name drawn large; `low` over a list, whose first rows must show on the first screen                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Card           | `Cards`, `lists.css`                 | a picture zone, then the name and a line beneath, at the same place with or without an image. The zone is 4:5 for a person, a cover’s own ratio for a volume, 16:9 for the rest. Without an image of its own it shows the faces of who belongs there at the reader’s position (a crew’s captain, or two of its members at least; a fruit’s eater), three at most and two on a phone, else the Japanese name in `--deep` on `--soft`, down the zone for a person. A place or a ship is a short tile: its mark, its name, its Japanese name. One or two cards alone lie down |
| Card grid      | `CardGrid`                           | fills the width; beside a box of facts, four to a row (six without one), so the twelve first cards make full rows; the rest of a longer cast opens in place (`.rest`)                                                                                                                                                                                                                                                                                                                                                                                                      |
| Palette        | `SearchPalette`                      | results as you type, grouped by type; full screen on a phone; the matched letters underlined in `fg-3`                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Position sheet | `PositionSheet`                      | manga or anime, a number, its arc; a bottom sheet on a phone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Position bar   | `PosBar`                             | on a page without a position, or past it: what is shown and how to move; on a chapter or an episode, « J’ai lu ce chapitre » first                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Tabs           | `Fiche` (`.stabs`)                   | underlined, a count in a pill when the tab lists things                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Box            | `Infobox`                            | where the page sits, with its rank; dated rows; what it holds, with its span (« du ch. 69 au ch. 95 »); « Proposer une correction »                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Images         | `PageImages`                         | the band at the foot of a page, one height, then the window: the image, its credit, previous and next; Escape gives the focus back                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Value          | `ValueDetail`                        | dotted when checked, dashed when not, amber when flagged; detail on hover or tap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Row            | `Row`                                | two lines (name, then role); chapter or episode on the right, under the name on a phone; 44 px thumbnail; side by side (`RowList cols`) where the list has the whole page                                                                                                                                                                                                                                                                                                                                                                                                  |
| Number strip   | `Nums`                               | an arc's or a volume's chapters, a window of 24 around the page's own; past 60 numbers, plain links drawn from their runs (`NumberGrid`), without the page's name on hover                                                                                                                                                                                                                                                                                                                                                                                                 |
| Table          | `.tbl` in `FicheSections`            | a value's history: value, since, until (when one ends)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Bounty         | `FicheSections` (`Bounty`)           | the bounty at the position in large on `sun-2`, the earlier ones beside it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Tiles          | `SectionTiles`                       | six sections, each in its hue with one Japanese character; the home and the menu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Route          | home                                 | the sagas up to the reader's position, the rest one unnamed stretch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Chronology     | `/chronology` (`.arcs`, `.trk`)      | one line through every arc, each saga a quiet 14 px label above its arcs; a dot per arc, the reader's own in yellow; a bar on the scale 1 to the position; on a phone, the bar under the name and 44 px targets                                                                                                                                                                                                                                                                                                                                                            |
| Link map       | `LinksTab` (`.lmap`, `.nd`)          | the page in the middle, up to twelve neighbours around it on even rows, each under the relation that leads there; solid lines to them, dashed between two of them; beside the list from 900 px of content, over it from 600, left out below; hidden from screen readers, which get the list and the dashed links in words                                                                                                                                                                                                                                                  |
| Segmented      | `.seg`                               | two to four choices side by side, buttons or links; the current one on `--color-active`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Sort           | `[type]/page.tsx` (`.sorts`)         | at the end of the line of filters: presence (only with a position, on twelve pages or more, once a quarter of them was counted up to it), arrival, name; none on numbered works                                                                                                                                                                                                                                                                                                                                                                                            |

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
