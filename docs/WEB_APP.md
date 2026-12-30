# Public wiki app (`apps/web`): onepiece.wiki

The public, read-only wiki over the SQLite artifact (`dist/onepiece.db`,
ADR-086). This doc is the architecture and presentation spec of the app
as rebuilt on Next.js (ADR-141); the strategic rationale is ADR-027, the
presentation-layer contract is ADR-091, and the spoiler semantics are
`/docs/DATA_MODEL.md` § progression cursor + `/docs/EPISTEMIC_MODEL.md`.
The look (tokens, components, motion) is `docs/design-system.md`; the
direction and what Thibault refused are `docs/VISION.md` and
`docs/design.md`.

## Identity

- **Name**: onepiece.wiki (header wordmark; `<title>` suffix).
- **What it is**: a light wiki where each page has its colour
  (ADR-149): its sections in the header, a band with the page's name,
  then the text and its box of dated facts beside it. Every fact says the chapter (and, when the data has it, the
  episode) it comes from, and nothing past the reader's position is
  sent.
- **What it is not**: a database dump (types listed raw, no text), a
  franchise "databank" with a generated hero per page, a SaaS app. The
  previous directions (v11 « Deep Water », ADR-111) were refused on
  2026-12-16.

## Non-negotiables inherited from the repo

- Read-only: the app NEVER mutates data. All contribution flows link out
  to the dashboard.
- Every page must degrade gracefully when data is missing (no image → no
  slot; no text → the box and the lists carry the page; unknown entity
  type → generic template).
- No business logic in components: view-models are computed in
  `apps/web/server/views.ts` (server) and `src/lib/` (pure), components
  render them.

## Rendering and cache (ADR-141)

Next.js 16, App Router, on Node (Vercel Functions). Every page is
rendered on the server for the reader who asks, from their cookies
(`web_locale`, `web_progress`), so every page is dynamic and private:
no shared copy, no client-side refilter, no flash of spoilers. The
database is read with `node:sqlite` under Node and `bun:sqlite` under
Bun (`server/sqlite.ts`); `next.config.ts` traces it, and the schema
files, into the function.

The shared copy of the cookieless home (ADR-135) is gone with the old
app: it saved one function call per anonymous visit and cost a reload
after hydration for every reader with a position.

Fonts: Gabarito and Figtree, self-hosted from `public/fonts/` (SIL OFL),
two files each, cut by script; the Latin files are preloaded from the
root layout.

## Spoiler gating (the "non-spoil" part)

The user's progression is a multi-dimensional cursor
(`DATA_MODEL.md`): v1 axes are `manga_chapter` (number) and
`anime_episode` (number). Stored in the `web_progress` cookie as JSON;
absent cookie = **no filtering** on the home page, the lists and the
search, but for the titles of volumes (rule 8); an entity page without a cookie is drawn as at its first
sight (`firstSightOf`: the page itself for a chapter or an episode,
else its first appearance, else the earliest chapter or episode it is
dated by or linked to, else only its undated facts), with a bar that
says up to where and invites the reader to say where they are
(§ Pages and tabs). A page that also debuts in the other medium is drawn
at both debuts (`debutBesides`, `server/entry.ts`: the earliest chapter
or episode among its own appearance links, kept only when the
adaptation puts it within twenty chapters of the other debut, since the
anime's links often start late (Clover: ch. 391, first linked to ep.
1119); never for a chapter or an episode, whose other medium is its
adaptation), and the bar names both, as the page is drawn: the chapter
raised to what the episode already reaches when the page first shows in
the anime (Alice: ep. 381, ch. 489, not her ch. 487),
(« Cette fiche s’arrête au chapitre 1 et à l’épisode 1 »). A page of the
story nothing dates (268 of 4050 on 27/12, the fruits of the films
among them) opens when no position is given, with only its undated
facts and no bar. The cursor a page is drawn at says the reader gave no position
(`UnpositionedCursor`, `loadFiche`), so what nothing dates still shows
there, as in the lists: the page itself, its links to other such pages
(Ann and the Bijo Bijo no Mi), and those of a dated page drawn at its
first sight (Artur Bacca, at ch. 765, and the Dero Dero no Mi). A
dated page drawn at its first sight holds a spoiler-sensitive value
nothing places, which may come after that chapter. Once a position is
given, all of these may come after it (rule 5).

Semantics (v1):

1. A historisable entry with `since: "<type>:<n>"` on a numeric source
   axis is VISIBLE iff `n <= cursor[axis]`. Entries with no `since`, or
   anchored to a source off the two axes (a film, an SBS), are visible,
   except for a property marked `spoiler_sensitive` (rule 5).
2. Cross-medium reachability: a reader who gives only an episode has
   also reached, on the manga, the lower median of the chapters each
   episode up to theirs adapts (`adapted-by`), never going back, and
   facts are gated by both (`gateCursor`, `mangaReachedAt`,
   `server/progress.ts`; settled on 26/12, Thibault can reopen it). The
   median, not the furthest chapter, so that one stray link cannot open
   hundreds of chapters. Without it, every name dated by a chapter fell back to
   its slug for an anime watcher. The header still shows the episode
   the reader gave. A manga reader keeps an empty anime axis: an
   episode adds facts the chapters do not hold.
3. An entity page whose every `appears-in`/`first_source` anchor is
   beyond the cursor renders as a "not yet in your progression" screen
   (data withheld) rather than a 404: the reader chose the URL; we
   warn, we don't gaslight. What it can print of the NAME is whatever
   rule 7 allows, which for an entity gated on its own existence is the
   slug, never the authored name.
4. Epistemic reveals: an entry whose `epistemic_status` is a
   believed-state with `actual_value` shows ONLY the believed value
   until the revealing source (the entry carrying the revealed state)
   is within the cursor. Until then the entry goes out as a plain
   value: neither its status (« believed by the world ») nor its
   qualifiers (`believed_by`, `known_truth_by`) reach the browser, since
   either tells the reader the value is false (`givesAwayReveal`,
   `server/progress.ts`). A status the story gives at that moment
   (`rumored`, `implied`) shows. The reveal is a later entry that holds
   the truth, or is `confirmed` or `revealed_to_reader`; for a
   `retconned` entry, the one that holds its `superseded_by`, wherever
   it is listed (`isRevealed`). A link has no later entry: its
   `revealed_since` is the reveal, else its `until`.
5. Relation edges carry `since` too: same rule as (1). An `until` past
   the cursor, on a link or a value, is withheld. An edge to a
   page the reader has not met (its first appearance is beyond the
   cursor) is withheld as well, whatever its own date.
   A page its data does not date on an axis (a volume, a saga, an SBS,
   a character first seen in a databook) is dated by what it is linked
   to, from the surest clue to the loosest: the earliest linked chapter
   or episode; the date of the page it first appears in (an SBS, by its
   volume's chapters); the earliest first appearance of its linked pages
   (a saga by its arcs). The manga wins whenever a chapter is linked: a
   manga reader never reaches an episode, so a page dated by one would
   stay hidden from them (`entryFor`, `server/entry.ts`). The sequence
   (previous, next, « of 115 »), the lists, the links and the search
   follow it; the search after its SQL gate, before its limit.
   A page of the story nothing dates at all (`isUndated`) could come
   after any position: once one is given, it is in no list, search,
   link or count until the reader stands at the last chapter and the
   last episode (« Je suis à jour »; ADR-142, settled on 27/12,
   Thibault can reopen it). Its own page says it is not placed in the
   story yet and names what opens it: the last chapter and episode, or
   only the medium the reader has not finished, which « Changer de
   position » then opens on (`axisToFinish`). A new chapter closes it
   again until the reader reaches it, since the page may come from that
   chapter. A platform, a company, a reference and the databook cards,
   known by their number alone, say nothing of the story and stay open
   (`NOTHING_OF_THE_STORY`, an ADR-091 binding); any other work or
   object nothing dates (a volume, an SBS, an image, a figure) waits like
   a page of the story, since its title or caption could spoil. A link
   to where a work is read or watched (`available-on`) is real-world
   data and is never withheld
   (`DATA_MODEL.md`, « Availability links »).
   A value of a property the schema marks `spoiler_sensitive` (a status,
   a bounty, a classification, an occupation) follows the same rule
   (ADR-143, settled on 27/12, Thibault can reopen it): dated by a
   chapter or an episode, it shows from there; by another source, once
   the story holds all that source covers (an SBS at its volume's last
   chapter, since it is printed with the volume); by nothing, or by a
   source nothing places (a databook card), only to a reader at the last
   chapter and the last episode. A dated page drawn for a reader with
   no position stops at its first chapter, so it holds these values
   too; a page nothing dates shows them to that reader, as the lists
   do (`isBeforeEverything`). A reader of one medium never sees them,
   and a new chapter holds them again until the reader reaches it. Their row leaves the box, the history,
   the lists' tags and filters and a crew's total bounty, with nothing
   in its place; the panel of missing facts never calls such a value
   missing. Any other undated value (a name, a birthday, a release
   date) tells nothing of the story and shows (`isValueOpen`,
   `server/values.ts`).
6. Images: an image whose `spoiler_since` or link date is beyond the
   cursor is not sent, nor is one without a date. Dated by a volume or
   an SBS, it waits for all that source covers, like a sensitive value.
   A reader with no position gets, in the lists too, only an image from
   the page's first sight: a later look in the list of everyone would
   tell them the story.
7. **Names are gated like values.** See § Display names below: the one
   rule that used to have an exception, and no longer does.
8. **A volume's title waits for its last chapter** (`isTitleOpen`,
   `server/entry.ts`, an ADR-091 binding; settled on 29/12, Thibault can
   reopen it): volume 103 is « Warrior of Liberation », the title of
   chapter 1044, and its page opens at chapter 1036. Until its last
   chapter it goes by its number, on its page, in its values, in the
   lists, the links and the search, which finds it by its number
   (« tome 103 », `numberedHits`), not by its title. Unlike the rest of the lists, this holds for a reader who gave
   no position: 115 titles in a row tell the story. A page drawn at its
   first sight is « Tome 103 » too.

The cursor UI: the header button names the position the way a reader
says it (« Ch. 1043 »), or « Dire où j'en suis » when
there is none. It opens a sheet (`PositionSheet`): manga or anime, a
number, the arc it falls in and where it starts (« depuis le ch. 909 »,
never where it ends: at a number inside it, it is not over), « Je suis à jour » and « Oublier ma
position ». The cookie is written in the browser and the page is
rendered again on the server (`router.refresh()`), so nothing past the
position ever reaches the browser.

**Moving it from a chapter or an episode** (`src/lib/read-mark.ts`,
settled on 27/12, Thibault can reopen it). On a chapter or an episode
the reader has not reached (the page drawn without a position, or past
theirs), the bar's first button is « J’ai lu ce chapitre » (« J’ai vu
cet épisode »): it sets that axis to the page's number and keeps the
other as the reader gave it; the second opens the sheet. On the page of
the very chapter the reader is at, the pager's « Suivant », hidden
because the next one lies past the position, becomes « J’ai lu le
chapitre suivant » over « Chapitre 1044 »: its number and address, never
its title (`SequenceView.beyond`). Both read the position the reader
gave, not the gated one, and an anime watcher is never offered a
chapter: their chapters are worked out from the episode, which a
chapter set by hand would stop (`movedTo`). A click asks the same rule
again of the cookie as it is then (a page left open in another tab was
drawn for an older position), never moves an axis back, and shows the
loading line while the page is drawn again. An episode past a manga
reader who gave no episode says so, rather than « plus loin que ta
position ». The home keeps its own « J’ai lu le chapitre
suivant ».

## Display names: one resolution, one gate

A name is a historisable value like any other: a character can be
renamed at chapter 96, and the Gomu Gomu no Mi becomes the "Hito Hito
no Mi, Model: Nika" at 1044. **Showing a reader a name they have not
reached is a spoiler**, exactly like showing them a bounty they have
not reached.

`resolveEntityName` (`server/views.ts`) therefore does NOT read
`canonical_name_key`. It runs `DISPLAY_NAME_SQL`
(`server/search-sql.ts`): the _same statement, with the same
`search_gates` predicate_, that labels a search result, so a page
title, the hero, the `<title>` tag, a chip, a link label, a listing
card and a search hit cannot disagree about which name the reader has
reached. Ordering mirrors what the builder recorded in `name_rank`:
`canonical_name_key` first, then the entity type's
`display_name_properties` in order, latest entry winning, reader locale
as the last tiebreak.

The infobox's name row says the same name as the title: a later alias
(Brook, « Demon King Satan-sama » from chapter 592) is in the history of
names, never in the box.

Because the gate sits in the WHERE clause, a canonical name the reader
has not reached does not exist for that query, and resolution falls
through to the name that WAS in force at the cursor.

Two fallbacks, in order:

1. the entity carries no indexed candidate name at all: its
   `canonical_name_key` is not held by any localizable property, which
   is what an `image` entity does. Such a key carries no `since`, hence
   no progression anchor, so it is resolved straight from
   `translations` exactly as before;
2. the entity HAS names and the reader has reached none of them:
   **degrade to the slug**. Reaching for the raw key here is the leak.

_History_: until 2026-08-27 this function resolved
`canonical_name_key` without the cursor, so an entity page could title
itself with a name from beyond the reader's progression while search
correctly refused to surface it. The corpus never exhibited it (every
multi-named entity happens to declare its EARLIEST name as canonical),
which is why `apps/web/server/__tests__/display-name.test.ts` grafts
two synthetic entities onto a throwaway copy of the artifact and
mirrors the two search cases: a later NAME, and a later EXISTENCE.

## Canon-scope context (live-action, films…)

Navigation carries an optional `scope` search param (e.g.
`?scope=live_action`, values from the `canon-scopes` vocabulary).
A page opened with it is drawn in that scope, and the links to its tabs and its
redirects (old address, renamed tab) keep it. Links to other pages drop
it (settled on 29/12, Thibault can reopen it): the view model computes
`propagateScope` (the scope an entity whose `canon_scope` latest value,
or type `live-action-series` / `live-action-episode`, implies), but no
entity carries a live-action value yet, so there is nothing to carry it
to. The links take it with the first live-action import.

Effect on an entity page (v1 = images + flagged values):

- **Images**: prefer `depicted-by` targets whose `source_origin`
  matches the scope (`live_action` scope → `live_action` images;
  default scope → manga/anime origins first). Fallback: any
  spoiler-visible image, else no image.
- **Values**: entries whose `canon_scope` qualifier matches the scope
  are preferred over unqualified entries where both exist for the same
  property; entries scoped to a DIFFERENT scope are dropped from the
  main infobox (they remain in the full data view via the dashboard).
- Without the param, default behaviour: unqualified + `manga`/`anime`
  scoped values, and non-live-action image origins preferred.

## Pages and tabs

| Address                   | Page                                                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                       | home: the reader's position, the road of sagas up to it, what they just crossed, the latest releases (titles past the position hidden), the sections; with no position, the sections and the first arcs |
| `/{segment}`              | a type's list: name filter, the schema's facets, 100 rows a page                                                                                                                                        |
| `/{segment}/{slug}`       | an entity page: title, original name, tabs, the overview with its box                                                                                                                                   |
| `/{segment}/{slug}/{tab}` | one tab of it                                                                                                                                                                                           |
| `/search?q=`              | search results                                                                                                                                                                                          |
| `/chronology?axis=`       | every arc on the axis followed, up to the position (`server/chronology.ts`)                                                                                                                             |
| `/credits`                | who holds the rights of the images and where they were taken, no count (`src/lib/image-notices.ts`)                                                                                                     |
| `/takedown`               | how to have an image removed                                                                                                                                                                            |
| `/legal`                  | the legal notice (`src/lib/legal.ts`)                                                                                                                                                                   |
| `/design`                 | the design system at full size, `noindex`, linked from nowhere (`docs/design-system.md`)                                                                                                                |

**Without a position**, an entity page opens as at its first
appearance (the cursor set to that chapter or episode, or to the page's
own number for a chapter or an episode), with a bar that says so and
offers to set one. The home, the lists and the search show everything
until a position is set.

**The chronology** (`server/chronology.ts`, settled on 27/12, Thibault
can reopen it): the picker's scale of arcs (`buildProgressPicker`), cut
like every page. On the axis followed, an arc appears once its first
chapter or episode is reached and its page is open to the reader. Each
axis judges on its own when an arc is over: once a later arc has a range
there, so the last one published never is (its last linked chapter is
not its end), and, with a position, once the reader is past its last
chapter or episode there (the position capped at the last release). They
have then seen what came after, so its end tells them nothing new; on
its last one the arc is not over yet, and the anime can still run an arc
the manga has left. An arc not over on an axis shows where it started
there (« depuis le ch. 909 et l’ép. 890 », « ch. 909 à 1057 · depuis
l’ép. 890 »), never where it ends. Once the reader gave a position, an
axis they left empty counts as zero, as on every page: a reader of
chapters alone sees no episode number, and the column says « Chapitres
». A reader of episodes alone sees the chapters those episodes adapt
(`gateCursor` fills the manga from the anime), never more. The page
offers the axes the reader gave (both without a position): an episode
alone reaches the chapters it adapts, but a manga axis would then speak
of chapters never read, and the anime axis already names them. `?axis=`
asks for an axis and is ignored when it is not offered. Names go through
`resolveEntityName`. Arcs of the anime alone have no saga in the data,
so the page leaves them out, as the picker does, and says so on the
anime axis. The span texts are `src/lib/chronology-text.ts`, the scale's
geometry `src/lib/chronology-scale.ts`; the tests sweep every chapter
and every episode alone, and a grid of both. The closing note says where
nothing more is shown, or that the position is the latest release; a
page with no arc (a cookie written by hand at 0) offers the position
sheet.

**Tabs** (`src/lib/fiche-tabs.ts`, settled on 20/12): Présentation
first and Sources last; between them a tab exists only when it shows
more than the overview (a crew's members past eight or with former
members, a fruit's users, relations, appearances, a container's
lists). A count goes on a tab that lists pages, never on a text. One
address per tab, in English, that never carries the position.

**Relations** (`src/lib/page-links.ts`, `server/graph.ts`,
`src/lib/link-graph.ts`, settled on 29/12, Thibault can reopen it): the
tab lists every link of the page, by relation: those the overview does
not show, then for a character the crews and the fruit it does show, so
the list is whole. It does not exist when the overview shows them all. The two
directions of a mutual relation (family, ally, friend, rival, enemy) are
one group, and « holds » is left out for the fruit « ate » already
names. A link's qualifiers are not shown when nothing dates them (« sworn
brother », « killed »): they can tell more than the link does. The role
and the rank in a crew are, as the overview already shows them; the date
of joining is not, until the import's default dates are checked. A crew's
members and a fruit's users keep their own tab.

Beside the list, a map draws the page and its first twelve neighbours,
with a dashed line between two neighbours linked to each other. It is
drawn on the server, with no script, and only when it says more than the
list: three neighbours at least, and either two relations or one link
between neighbours. On 29/12 that is 7 pages; the imports of links will
bring the others. Both ends of a dashed link are gated like any link
(`linksAmong`). A phone gets the list alone.
Each line is bent clear of the names it does not join
(`src/lib/link-route.ts`); in a frame full of names on two lines, some
pairs have no clear way and keep the least bad.

**The box** (`server/facts.ts`, settled on 27/12, Thibault can reopen
it): beside the page's own values, rows read off its links. A numbered
page (chapter, episode, volume) is titled by its number (« Chapitre
69 ») with its name under it, also when the name is still only « Chapitre
1043 »; its box leaves out that number and that name, and its previous
and next pages say their number over their name. A chapter gives its
volume (« Tome : 8 ») and its arc, each with its rank (« 7ᵉ chapitre sur
9 »), then « Dans l’animé », the episodes that adapt it; an episode « D’après »,
the chapters it adapts, within the position like every edge (rule 5);
past four, a contiguous run reads as a span and leaves the page's
Apparitions tab, a run with gaps keeps it. An arc gives its saga and
its rank there (« 5ᵉ arc de la saga »), the span of its chapters and
episodes (« du ch. 69 au ch. 95 », « 27 chapitres » under it) and the
volumes they sit in; a saga the same spans, through its arcs; a volume
the arcs of its chapters; a crew of more than eight members its size,
after its captain. The first appearance reads « Connu à partir de »
(`Known from`): the page opens where the story gives the name, which can
come after the character is first seen (ADR-151). One a row already names
is not repeated. A page's first appearance gives the chapter and the episode
side by side (« ch. 551 · ép. 460 », the chapter's title then left out)
when the page has that second debut (`debutBesides`, above) and the
reader has reached it (`EntityView.firstBesides`); never taken from the
chapter's adaptation alone, which can be far from the debut (chapter 1
is adapted by episode 4, and an anime debut can come first). The dates of values and links keep
their one source until the import records a date per axis.

A length is given only once the container is over at the reader's
position: one of its type with a higher number has begun there (not only
the next, which may open in the anime), and every page it holds is
within it. Until then the count says « jusqu’ici » and the span stops at
the position; the last arc published is never over. A saga never gives
its number of arcs. The rows come from the `part-of-*`,
`adapted-by` and `member-of` edges of the page kinds that have a
template (sources, containers, crews); a page without them gets none.
`facts.ts` is part of the presentation layer, like `views.ts`, for the
bindings ADR-091 allows; the numbered titles and what the head says
are in `src/lib/heading.ts` and `src/lib/refs.ts`.

**Rows**: a list row holds two lines, the name, then its role or
identity line, with the chapter or episode on the right (under the name
on a phone). A strip of numbers (an arc's chapters) shows a window of
24 around the page's own (`src/lib/nums.ts`).

**Values**: a value still to verify (`review_status` other than
`reviewed`, an absent status included) is underlined in dashes; its
detail (source, since, until, why) opens on hover or tap
(`ValueDetail`).

**Sections**: the menu and the footer group the types by their schema's
`ui_hint.group`: « Univers », « Histoire » (sources, narrative,
events) and « Le wiki » (meta, then the image credits, the removal of an
image and the legal notice), with the
language switch beside them. The labels are the schema's
`plural_labels` (`docs/SCHEMA_SPEC.md`).

## Search (ADR-108)

Full-text, typo-tolerant, multilingual, and spoiler-gated: the
maintainer's requirement verbatim: « Recherche complète, par texte
poussé, gestion des fautes ou multilangues. »

**Where the work happens.** The index is built into the SQLite
artifact by `packages/db-builder` at `bun run build:db` time
(BUILD_PIPELINE.md § 9) and is never touched at runtime. `apps/web`
only queries it:

| file                          | role                                                                                                                                                                                                                                          |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server/search-sql.ts`        | the SQL of both passes + the spoiler gate + the FTS5 MATCH expression + `DISPLAY_NAME_SQL`, which the WHOLE app uses to resolve names (§ Display names). Pure strings and parameter arrays, so the gate is unit-testable without an artifact. |
| `server/db.ts`                | the prepared statements (lexical, fuzzy, display name, has-display-name), created once per process.                                                                                                                                           |
| `server/search.ts`            | the policy layer: how the passes combine, how a hit becomes a rank, how a result becomes a card.                                                                                                                                              |
| `src/app/search/page.tsx`     | `/search?q=…`: rendered on the server at the reader's position.                                                                                                                                                                               |
| `src/app/api/search/route.ts` | the palette's answer (`src/lib/palette.ts`): the same search, gated the same way, cut to twelve hits.                                                                                                                                         |

**Two passes.**

1. **Lexical**: FTS5 prefix matching over `search_fts`, ranked by
   `bm25`. Answers almost every query: exact words, prefixes ("lu" →
   Luffy), multi-word (all terms must occur in the same string) and,
   through the `unicode61 remove_diacritics 2` tokenizer: accents
   ("equipage" → « Équipage du Chapeau de Paille »).
2. **Fuzzy**: Sørensen–Dice trigram overlap against each document's
   best-matching WORD, run once per query term and **intersected**
   across terms. A strict fallback: it fires only when the lexical pass
   found nothing, so a working query never pays for it and never gets
   near-miss noise mixed in. Terms shorter than four letters are not
   fuzzy-matched (below that every short word is a near-neighbour of
   every other: "hat" is a 0.57 Dice match for "chat"). This is the
   typo tolerance: "zorro" → Roronoa Zoro, "nammi" → Nami,
   "marinford" → Marineford. The page says so ("No exact match,
   showing the closest entries") rather than pretending.

**Multilingual.** The index carries one row per UI locale that has a
value. A query matches rows in ANY indexed locale, so a French reader
finds an entity by its English name and vice versa; the reader's own
locale only gets a small ranking bonus, and the result is always
**labelled in the reader's locale**. `ja` / `ja-latn` are data locales
(ADR-095) and are deliberately not indexed: a search hit is a
surfacing, and those never surface in the public UI.

**Ranking** is `match quality × string weight × entity-type weight`,
all readable constants in `server/search.ts`:

- _quality_: exact string 1.0 · whole-string prefix 0.85 · lexical
  0.60–0.80 by bm25 rank · fuzzy 0.15–0.50 by Dice. A fuzzy hit can
  never outrank a real one.
- _string weight_: `name` 1.0 · `slug` 0.7 · `text` 0.5. Which class a
  string belongs to is decided by the BUILDER from the schema
  (`romanizable` marks a name-like property type), never from a list of
  property ids.
- _entity-type weight_: a presentation binding (ADR-091) so the
  character "Nami" beats the chapter titled "Nami". Every id absent
  from the table degrades to a high default (0.85): an unlisted type is
  unranked, not demoted.

Only the best-scoring string per entity survives: a page is one
result, whichever of its names matched.

### Spoiler gating: the subtle part

Every indexed string carries the progression anchors that gate it
(`search_gates`): the entity's own existence anchors (its id when it is
a numbered source, plus its `first_appearance_source`) AND the entry's
own `since`. The reader's cursor is applied as a `NOT EXISTS` predicate
**in the WHERE clause of every pass**, so SQLite excludes gated rows
before the `LIMIT`. Post-filtering a limited result set would silently
drop results.

Two distinct cases, both covered:

- **The entity's existence is the spoiler.** `event:nika-reveal` is
  anchored at chapter 1044. At cursor 100 no query reaches it, not its
  name, not its French name, not its slug, not the bare word "nika".
  It returns **nothing**, never a redacted "hidden result" row: such a
  row would itself announce that something exists later. It is not
  counted either.
- **The entity exists, a LATER NAME is the spoiler.** Luffy exists from
  chapter 1; "Straw Hat" is his epithet only from chapter 96. At cursor
  50, searching "Straw Hat" does not return him, but "Luffy" does, and
  the crew _named_ "Straw Hat Pirates" since chapter 1 still shows up. The
  slug spells the canonical name, so it waits for that name as well:
  « robin » does not find « Miss All Sunday » before chapter 177. Known
  limit: her address says `nico-robin` from chapter 114, since a page
  has one slug.
  The rule gates strings, not words. Likewise the Gomu Gomu no Mi is
  findable under its old name at cursor 100 and not under "Hito Hito no
  Mi, Model: Nika".

The **label** of a result goes through the same gate, and, since
2026-08-27, through the same STATEMENT as every other name on the site
(`DISPLAY_NAME_SQL`, § Display names above). `resolveEntityName` runs
it too, so a renamed entity is listed under the name it had at the
reader's cursor AND its page titles itself with exactly that name;
search no longer needs a label of its own. Everything else on the card
(identity line, status tag, image) comes from the same
`buildEntityCardView` a listing uses, already spoiler-checked.

Covered by `apps/web/server/__tests__/search.test.ts` (both spoiler
cases against the real artifact), `.../search-sql.test.ts` (the gate is
in the WHERE, before the LIMIT), `packages/db-builder/__tests__/search.test.ts`
(what the schema makes searchable, and the gate rows) and
`packages/schemas/__tests__/search-text.test.ts` (folding + typo
similarity).

### The palette (⌘K)

⌘K, Ctrl+K or « / » opens the palette over any page (`SearchPalette`,
Base UI Dialog): results as you type, grouped by type in the ranking's
order, arrows to move, Enter to open, « Tous les résultats » for the
page. It asks `/api/search`, which runs the same search at the
position of the request's cookie: a hit past it is never sent.

## Contribute

The box and the « missing » block of every entity page link
« Proposer une correction » to the dashboard
(`NEXT_PUBLIC_DASHBOARD_URL`, default the production dashboard,
`src/lib/dashboard.ts`).

## URLs

Page URLs are **`/{segment}/{slug}`**, where the segment is the
type's `url_segment` from its schema (`/characters/monkey-d-luffy`,
`/chapters/1044`), type listings at `/{segment}`, tabs at
`/{segment}/{slug}/{tab}`. The entity TYPE ID is still accepted in
place of the segment (`/character/…`) and redirects to it; the
canonical address names the segment form (ADR-138, `docs/SEO.md`). The
historical `/e/{type}/{slug}` and `/t/{type}` paths redirect
permanently (308, `next.config.ts`). A static segment wins over a type
segment, so no entity type may be named `search`, `legal`, `credits`,
`takedown`, `chronology`, `design` or `api`.

## Images

One switch, `src/lib/images.ts`, shows or hides every image of the work;
what may be shown and how to take it down are in `docs/IMAGES.md`. The
rules of choice are in `server/images.ts`: the top of the page, the cards
and the rows take the best image the reader may see, and the page takes
that image's hue. A list's card with no image of its own takes the
faces of a crew's members or of a fruit's eater (`facesOf`), each under
both gates, its link's and its image's; a member alone who does not lead is
not shown.
The home takes the cover of the last volume read through (`homeImage`),
volume 1's without a position. The band at the foot of a page
(`PageImages`) lists its
images and opens a window with their credit. There is no gallery tab: an
old address with `tab=gallery` opens the page's first tab.

## i18n

UI strings FR/EN (`src/lib/chrome.ts`) from the reader's locale (the
`web_locale` cookie set by the footer's switch, else Accept-Language).
Data translations come from the artifact's `translations` table;
missing locale falls back to EN then to the key. URLs stay locale-free
(slugs are English, CLAUDE.md).

## Out of scope for this step (ROADMAP Phase 6.x)

OG images and JSON-LD (`docs/SEO.md`), the atelier in this app (step 3),
PWA/offline.
