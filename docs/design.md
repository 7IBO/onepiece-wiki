# Reference design: OnePiece.wiki

The index of the public site's design: where its canvases live, which
code they show, and the grid of pages × states. The method is the
`design` skill of the common kit; the redesign's direction is
`docs/REFONTE.md` (ADR-134), the taste calibration `docs/VISION.md` §4.
This file covers `apps/web` only; the dashboard has no reference yet.

## Links

| What                                         | Link                                              |
| -------------------------------------------- | ------------------------------------------------- |
| Design system                                | `docs/design-system.md` (ADR-149)                 |
| Canvas « OnePiece.wiki, design » (reference) | https://claude.ai/artifact/NDpNAphyctSRDeoyNFh2k2 |
| Canvas « OnePiece.wiki, refonte » (boards)   | https://claude.ai/artifact/QtfEamJjNMgezNVMN2jbnB |
| Archives 2026                                | Not made yet                                      |

The reference canvas has five pages: Accueil et navigation, Listes,
Fiches, Histoire (arcs, chapters, episodes), Recherche et erreurs. Each
frame is one view at 390 and 1280 px side by side, with its address, its
state and the commit it shows. Its screenshots are files of the canvas,
`project/img/<view>-<width>.webp`, which each frame links by that name: a
recapture replaces the files, and no address is copied by hand. A version
holds 512 files at most, and this one has 194: 128 images, 65 frames and
the index (settled on 30/12, Thibault can reopen it).

## Last recapture

Last recapture: `4183093` (30/12/2026)
Interface folders: `apps/web/src/`, `apps/web/server/`

The script `reference.mjs` of the skill reads these two lines: keep their
words.

`4183093` is the head of `main` after #250, the cards and lists of the
light design, which Vercel deployed to production. The previous capture
was `4913b07` (29/12/2026), the dark site; the canvas's history keeps it.
The capture runs a production build of the same code, with the SQLite
artifact built from the same `/data`.

## How to recapture

```bash
bun packages/db-builder/src/cli/build.ts
bun run -F @onepiece-wiki/web build
bun run -F @onepiece-wiki/web start &   # port 4200
bun run -F @onepiece-wiki/web reference:capture http://localhost:4200 dist/reference
```

A third argument, view ids separated by commas, captures those alone:
start a few side by side to go faster, each with its own output folder.
The official images come from `assets.one-piece.wiki`: where the network
refuses that host, the run says how many images are missing and fails.

`apps/web/scripts/capture-reference.ts` holds the list of views. It
captures in French (the home and the legal notice also in English). Long pages are cut at 7000 px tall at 390 px and 5000 px at 1280 px; `meta.json` keeps each
full height, and the canvas frame says where a page was cut. Without a
position a page stops at its entity's first appearance, so the pages of one
entity are captured for a reader who is up to date (`upToDate`).

A recapture converts the PNG files to WebP, replaces the images, updates the commit each frame
names, then the commit above. The canvas's earlier versions keep the old
ones: they are the « before » of the redesign (settled on 11/12, Thibault
can reopen it).

## This app's own rule

The common rule, with what `docs/REFONTE.md` part 3 adds: every visible
change of the redesign goes through a board on « Propositions » before
the code, and a pull request that changes a page shows its screenshots
before and after, at 390 and 1280 px. A new page or a new direction
waits for Thibault's approval on the board.

## Taste calibration

Kept in `docs/VISION.md` §4 (nine iterations, seven rejected) and in
`docs/REFONTE.md` part 1, « Ce qui est refusé ». Since ADR-149, the
note at the top of VISION §4 and `docs/design-system.md` win over the
older lines of VISION §4 and over ADR-111 and ADR-112. A remark Thibault makes on a board is added
to VISION §4 the same day.

## Witness data

No accounts: the site is public and the reader's only state is two
cookies (`web_locale`, `web_progress`).

- Complete entity: `character:monkey-d-luffy` (bounty history,
  affiliations, tabs).
- Almost empty entity: `character:bit`, `devil-fruit:nibi-nibi-no-mi`.
  Nothing dates either, so with a position both are closed until the
  last chapter and episode (ADR-142): capture them up to date.
- Declared position: manga chapter 50 (`web_progress={"manga":50}`),
  before Sabo's real first appearance; chapter 700, where the lists
  hold many images.

## Pages to look at

`docs/look.json` names the pages `look` opens with `--all`, the widths,
and the exceptions with their reason.

## Pages × states

« yes » is on the canvas; « no » is a state the page can have that is
not captured; « n/a » cannot happen, with the reason below. The site has
one light theme.

| Page                                                            | Canvas page | Empty             | Few          | Many        | Incomplete | Loading | Error           | Position set                    | 390 | 1280 |
| --------------------------------------------------------------- | ----------- | ----------------- | ------------ | ----------- | ---------- | ------- | --------------- | ------------------------------- | --- | ---- |
| Home                                                            | Accueil     | n/a               | n/a          | yes         | n/a        | n/a     | n/a             | yes                             | yes | yes  |
| Menu (every width)                                              | Accueil     | n/a               | n/a          | yes         | n/a        | n/a     | n/a             | n/a                             | yes | yes  |
| `/design`                                                       | Accueil     | n/a               | n/a          | n/a         | n/a        | n/a     | n/a             | n/a                             | yes | yes  |
| Position dialog                                                 | Accueil     | yes               | n/a          | n/a         | n/a        | n/a     | n/a             | no                              | yes | yes  |
| Search palette                                                  | Accueil     | no                | yes          | no          | n/a        | no      | no              | no                              | yes | yes  |
| Legal notice (French, English)                                  | Accueil     | n/a               | n/a          | n/a         | n/a        | n/a     | n/a             | n/a                             | yes | yes  |
| Image credits, image takedown                                   | Accueil     | n/a               | n/a          | n/a         | n/a        | n/a     | n/a             | n/a                             | yes | yes  |
| Type list (12 types)                                            | Listes      | no                | yes (sagas)  | yes         | n/a        | n/a     | n/a             | yes (five lists)                | yes | yes  |
| Character sheet                                                 | Fiches      | n/a               | yes (Bit)    | yes (Luffy) | yes        | n/a     | n/a             | yes (none, 50, 700, up to date) | yes | yes  |
| Character sub-pages (relations, appearances)                    | Fiches      | no                | yes          | yes         | n/a        | n/a     | n/a             | no                              | yes | yes  |
| Devil fruit sheet                                               | Fiches      | n/a               | yes          | yes         | yes        | n/a     | n/a             | no                              | yes | yes  |
| Crew sheet                                                      | Fiches      | n/a               | n/a          | yes         | n/a        | n/a     | n/a             | no                              | yes | yes  |
| Location, organisation, ship, weapon, event, document, platform | Fiches      | n/a               | yes          | n/a         | yes        | n/a     | n/a             | no                              | yes | yes  |
| Arc, saga, volume                                               | Histoire    | n/a               | yes          | n/a         | n/a        | n/a     | n/a             | no                              | yes | yes  |
| Chapter, episode                                                | Histoire    | n/a               | yes          | n/a         | n/a        | n/a     | n/a             | no                              | yes | yes  |
| SBS, databook card                                              | Histoire    | n/a               | yes          | n/a         | n/a        | n/a     | n/a             | no                              | yes | yes  |
| Chronology (manga, anime)                                       | Histoire    | n/a               | yes (ch. 50) | yes         | n/a        | n/a     | n/a             | yes                             | yes | yes  |
| Closed page: past the position, or not placed in the story yet  | Fiches      | n/a               | n/a          | n/a         | n/a        | n/a     | n/a             | yes                             | yes | yes  |
| Search results                                                  | Recherche   | yes (empty query) | no           | yes         | n/a        | n/a     | yes (no result) | no                              | yes | yes  |
| Not found (type, entity)                                        | Recherche   | n/a               | n/a          | n/a         | n/a        | n/a     | yes             | n/a                             | yes | yes  |

Why « n/a »:

- Loading: pages are rendered on the server and arrive whole. A thin line
  at the top says a page is on its way after 300 ms, too short for a
  capture (`docs/design-system.md`).
- Server error: no view triggers one without breaking the code.
  `/sitemap.xml` answers 404 until launch on purpose (#189, #192).
- Chronology, empty: only a cookie written by hand at chapter 0 reaches it;
  the position sheet starts at 1.
- Empty list: no entity type is empty in the data, but at a position a
  type can have nothing yet (no ship nor organisation at ch. 1, since
  those nothing dates wait for the end, ADR-142): the list then says so
  in one line.
- Both 404 views render the same page.
- Legal notice: static text, the same for every reader, whatever their
  position.
