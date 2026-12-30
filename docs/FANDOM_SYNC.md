# Fandom continuous sync (ADR-092)

How the wiki keeps up with onepiece.fandom.com after the one-shot
importers of ADR-079 and the sync registry of ADR-081. Three CLIs in
`packages/importers` were written for that, all three stopped (below):

1. **`fandom:analyze`**, full-wiki STRUCTURAL sweep: what categories
   and infobox templates exist over there, which fields they carry,
   and how all of it maps onto our schema catalogue and mappers.
2. **`fandom:updates`**, DATA delta detection: which already-imported
   pages changed, were renamed, or vanished since our last import.
3. **`data-sync`**, FACT by fact: what changed on those pages in a
   period, each change sorted into applied alone, proposed or flagged
   (ADR-147).

Only `data-sync --write` writes wiki content. They emit reports into
`packages/importers/reports/` (gitignored build artifacts). All
changes to `/data` still flow through the existing import → PR →
admin-queue path (ADR-079 §4).

> **Since 29/12/2026 nothing here reads Fandom's site or API** (ADR-150):
> its terms forbid robots. `FandomClient` refuses to send, so every
> command below but `fandom:dump` and `fandom:characters` stops with that message until it is
> moved to the official copy or removed.

## `fandom:dump`: the official copy (ADR-150)

Fandom publishes the wiki as one file. It is fetched, checked and
extracted **outside the repository**, and deleted after use: it is
republished nowhere, and it also holds the pages and discussions of the
wiki's members (`.gitignore` refuses it in case).

```sh
mkdir -p ~/fandom-copy && cd ~/fandom-copy
curl -O https://s3.amazonaws.com/wikia_xml_dumps/o/on/onepiece_pages_current.xml.7z
7z x onepiece_pages_current.xml.7z
cd - && bun run fandom:dump ~/fandom-copy/onepiece_pages_current.xml [--out DIR]
rm -r ~/fandom-copy
```

The copy of 29/08/2026 is 65 MB, 437 MB extracted, and reads in 15
seconds. The command writes `fandom-dump.md` and `.json` into
`packages/importers/reports/` and nothing into `/data`: the pages of each
kind we do not have, then the missing characters by number of chapters.

- **What is kept**: articles and templates, without their links to
  members. User pages, discussions and editors' names are left out.
- **What is not in the file**: anything the wiki computes. A chapter's
  volume, date and episode, and an arc's range, come from rendered pages.
- **When a name is given**: `name-reveal.ts` reads the notes of the page's
  own references (« Law's full name is revealed », chapter 763): the full
  name's reveal first, else the first note giving the whole name. A note
  that presents the character or gives part of the name is a **hint**: it
  is shown to the human who dates the name, and an import must never take
  it for a date. On that copy, 142 of the 1,134 missing characters seen in
  a chapter are dated, and 131 more have a hint.
- **Refused**: a file cut short, or of another wiki.

`dumpClient` gives the importers a `FandomClient` answered by the copy.

## `fandom:characters`: the characters dated by hand (ADR-151)

```sh
bun run fandom:characters ~/fandom-copy/onepiece_pages_current.xml [--stage]
```

It imports from the copy the characters listed in
`data/import/character-names.json`, and only them. The table says, for
each name, the chapter that gives it and what that chapter shows. To add
characters: read the chapter in the copy, add their names, run without
`--stage`, read the report, then run with it.

- **The page opens at the first name**, and its address is made from it:
  `trafalgar-law`, `mr-3`. Nothing on the page is dated before.
- **The page goes by the last name** that is not marked `alias`.
- **A fact without a chapter is left out**, a link too. A death with no
  chapter takes the one the table gives (`death`: shown or confirmed,
  and it wins over the page's reference), else it stays undated, so only a
  reader at the end sees it.
- **A false death is written** (`believed_dead`): presumed dead from the
  chapter that shows it to the one where they return, as for Pell. A page
  that says only « alive » would tell the reader too early.
- **A fruit is linked from the chapter that says who ate it** (`fruit` in
  the table, or the box's reference), never from its first use: a power
  is often shown long before it is explained. `without` refuses a fact.
  The fruit's own page opens there too, or at the chapter that names the
  fruit when that is told apart.
- **A name given only by a book** waits for the last chapter it covers: Blue
  226, Yellow 440, Green 594, Blue Deep 646, an SBS the end of its volume, a
  Vivre Card 1024 (the last set the copy lists, September 2021).
- **A ship and a weapon follow the same rules**, and their link to a crew or
  a wielder starts once both pages are open. One that ended is kept with its
  `until`, and left out when it ended before the name was given. The booklet
  of volume 10089 counts as a Vivre Card.
- **Occupations are not imported**: the box mixes covers, past and present
  jobs. They are written apart, only when current and dated by a chapter.
- **Left out for now**: ended memberships, and which chapters a character appears in. A chapter's
  list names people behind a mask, so it waits for its own review.

A character already in the base is left as it is.

### Organizations

`bun run fandom:organizations <export.xml> [--stage]` works the same way
from `data/import/organization-names.json`. A box dates a group at the
first drawing of one member (the Vinsmoke Family at chapter 43, for Sanji),
so the table gives the chapter that names it, its `kind` (a value of
`org-types`) and, when the story says so, the body it is `under`. The page
gives only the Japanese name; the French ones are written by hand. Left
out for good: trades (bounty hunter, yakuza), real companies, and groups
seen only in a game, a film or the anime. Left for later, small or hard to
date: Three Great Powers, Divine Squad, Kairiki Destroyers, Five Families
of the West, Prison Escape Team, Small Bird Delivery, Girls Ship, Umit
Shipping, and the Hyougoro, Kurokoma and Satchels families.

### Locations

`bun run fandom:locations <export.xml> [--stage]` reads
`data/import/location-names.json`. A box dates a place at its first
drawing (Pangaea Castle at chapter 142, named at 906), so the table gives
the chapter that names it, its `kind` (a value of `location-subtypes`) and
the place it is `within`. That link carries no chapter: it shows once both
pages are open, so a containment told later stays out (Shandora in
Skypiea). Left out: places seen only in a film, a game, a show or the
anime, and the two islands of Totto Land named only in an SBS (Yakigashi,
Kinko).

The sea of a place (`region`) carries no chapter either, so it never names
a half of the Grand Line the reader has not heard of: a page open before
433 (New World) or 594 (Paradise) says `grand_line`.

The French name of a page is the title of its page on the French wiki, as
the English page links it (`[[fr:…]]`, in the official copy): places, arcs,
sagas, crews, organizations, ships, weapons, fruits and characters. It is
written only where it differs from the English one (places keep both), with
some corrected by hand (a disambiguator, a missing word, a misspelling) and
"L'Équipage" shortened to "Équipage". A title that names another thing,
describes it, or is not French is left out, and a page with no link has no
French name: none is made up, but for a few plain translations of a name
the English page has ("Barbe Noire", the final saga).

A French title can tell a character's true name sooner than the dated
English one: "Alber" for King, "Mikita" for Miss Valentine, "Saint Nerona
Imu" for Imu. Such a title is never copied. A name goes on the value it
translates, so it opens at that value's chapter: Corazon stays Corazon until
763, then "Don Quichotte Rossinante".

## The loop

```
        STRUCTURE                              DATA
┌──────────────────────────┐      ┌────────────────────────────────┐
│ fandom:analyze           │      │ fandom:updates                 │
│  → fandom-analyze.json   │      │  → fandom-updates.json         │
│  → fandom-analyze.md     │      │    (the update queue)          │
└────────────┬─────────────┘      └───────────────┬────────────────┘
             │ diff vs. previous run              │ per queue entry
             ▼                                    ▼
  adjust schemas (DATA_MODEL first)     re-import via the existing
  and/or mappers; extend the            `import:fandom <kind> <page>`
  category/handled-param tables         flow → PR → admin queue
```

- **Structure**: run `fandom:analyze` periodically and diff the JSON
  report against the previous run. New infobox fields, new templates,
  or renamed categories on Fandom's side show up as report diffs. Act
  on gaps in schema-first order: new concepts go into
  `/docs/DATA_MODEL.md` and the schema catalogue before any mapper
  learns the field (CLAUDE.md rule).
- **Data**: run `fandom:updates`. Every
  `changed` entry is re-imported page-by-page through the existing
  `bun run import:fandom` flow, which ends in a labelled PR reviewed
  in the dashboard admin queue. `redirected` entries additionally
  need the ledger (`data/import/fandom-pages.json`) refreshed with the
  new canonical title + alias. `missing` entries are human calls
  (page deleted? renamed outside redirects?). **Nothing merges
  automatically.**
- **Decisions** (ADR-140): `import:fandom` reads every file of
  `data/universes/<u>/decisions/` before its first fetch and stops on a
  malformed one, then applies each entity's decisions when it writes:
  a rejected value or link is never written back, a kept one is put back
  if the page lost it. A value a human settled changes only by another
  decision.

## `fandom:analyze`

```sh
bun run -F @onepiece-wiki/importers fandom:analyze \
  [--full]             # schema-campaign preset: 40 samples, no cap
  [--samples N]        # pages sampled per infobox (default 5)
  [--max-infoboxes N]  # cap for bounded/partial runs
  [--out DIR]          # default packages/importers/reports/
```

**Two depths, two purposes.** The default (5 samples) answers _does
this field still exist_: enough to diff run-to-run and catch
Fandom-side drift. `--full` answers _what should the schema look like_:
40 samples per infobox, no template cap, which is what makes the value
profiles below statistically worth anything. Run `--full` once per
schema campaign, not on a schedule.

What it does, all through the polite rate-limited `FandomClient`
(1 req/s, UA-identified, response cache in `.cache/fandom/`):

1. `list=allcategories&acprop=size` (with continuation): every
   category + member counts.
2. `list=allpages&apnamespace=10` (with continuation): the whole
   Template namespace, filtered by name to infoboxes. **Why not
   `apprefix=Infobox`:** this wiki names its infoboxes with the local
   "* Box" convention (`Char Box`, `Chapter Box`, …), not MediaWiki's
   "Infobox *" convention, so a prefix query would miss every one of
   them. Both shapes are matched (`^Infobox…` or `…Box$`); `/doc`
   subpages are skipped.
3. Per infobox: one `list=embeddedin` batch (≤500 titles) as a capped
   popularity signal, then `action=parse` on the first N titles to
   inventory the infobox's fields with the existing wikitext parser,
   both their NAMES and their **value shapes** (`src/fandom/
   field-shape.ts`): fill rate, cardinality, max length, whether values
   are lists, and up to five real examples. The inferred shape
   (`number` / `date` / `wikilink` / `wikilink_list` / `template` /
   `enum_like` / `prose` / `text`) is what decides whether a field
   wants a property, a vocabulary or a relation: a name-only
   inventory cannot tell those apart. **Structure is read from the raw
   wikitext**, because `cleanValue` strips exactly the three signals
   that matter: `[[links]]`, `{{templates}}` and `<br>` separators.
4. Per infobox, the same sampled pages are surveyed OUTSIDE the
   infobox (`src/fandom/page-structure.ts`): section headings by
   frequency, **wikitable column signatures with row counts**, and
   `{{Qref}}` citation density. This is where most of the wiki's data
   actually lives: chapter and episode lists, cast tables,
   anime/manga differences, and the per-source anchors that fill the
   `since` axis and the appearance edges. An infobox-only inventory
   reports none of it.
5. Catalogue diff: entity types are loaded from
   `data/schemas/entity-types` + `data/universes/one-piece/schemas/
   entity-types`; each infobox field is marked `mapped` / `ignored` /
   `unmapped` against the mapper's exported handled-param list
   (`CHARACTER_HANDLED_PARAMS`, `CHAPTER_HANDLED_PARAMS`,
   `EPISODE_HANDLED_PARAMS` + `EPISODE_IGNORED_PARAMS`,
   `VOLUME_HANDLED_PARAMS`); each category is matched to an entity
   type via the maintained slug table (`CATEGORY_ENTITY_TYPES` in
   `src/fandom/analyze.ts`) with a singularised-slug fallback. Since
   ADR-109 ten templates are marked: Chapter / Char / Episode / Volume
   Box plus Devil Fruit / Crew / Ship / Organization / Weapon / Arc
   Box.

Output: `fandom-analyze.json` (machine-readable, diffable) and
`fandom-analyze.md` (summary: overview, field inventory with shapes
and examples, page structure, then gaps), each ending in an explicit
**gaps** section:

- unmapped infobox fields, sorted by occurrence (→ mapper backlog);
- categories with no entity type (→ modelling backlog / noise);
- entity types with no Fandom source found in this sweep (→ areas
  Fandom cannot feed; note a type whose infobox wasn't swept: e.g. a
  `--max-infoboxes` run: also lands here).

Exit codes: `0` on success, `1` on bad flags or any error (including
the refusal to read the live wiki).

### Running it from CI (the report loop)

The report is a gitignored build artifact, so a CI run would produce it
and throw it away. `.github/workflows/fandom-analyze.yml` keeps it: on
`workflow_dispatch` it runs the `--full` sweep, writes into
`docs/audits/`, and **commits the report to an `audit/fandom-structure-
<run>` branch**. The runner does the looking; the commit is how it
reports back. Nothing is merged, and the workflow never touches
`/data`.

## L'ordre d'import : les sources avant les sujets

**Constat du premier passage live** (2026-08-27, catégorie `Devil Fruits`,
60 pages). Le crawl a réussi en 75 secondes et les six mappers d'ADR-109
ont produit des entités correctes : `name`, `classification`,
`zoan_model`, chacune avec son ancre `since`. C'est `check:references`
qui a arrêté le run : **138 erreurs de référence**, toutes de la même
forme :

```
[ENTITY_REFERENCE_NOT_FOUND] devil-fruit:hie-hie-no-mi → manga-chapter:303
  at properties.name[0].since
```

Rien n'est cassé dans les mappers. Le corpus ne contenait que 34
chapitres, et chaque `since` produit pointe un chapitre qui n'existe pas
encore.

**La règle qui en découle**, et qui n'était écrite nulle part :

> Les **sources** (chapitres, épisodes, volumes, films) doivent être
> importées **avant** les entités qui s'y ancrent. Tout l'axe `since`
> repose sur elles ; importer un sujet avant ses sources produit un
> corpus qui ne valide pas.

Un fruit apparu dans un épisode filler (`devil-fruit:hiso-hiso-no-mi →
anime-episode:54`) exige donc aussi les épisodes, pas seulement les
chapitres.

### Les noms de catégories ne se devinent pas

**Deuxième constat du 2026-08-27.** Un run sur `Chapters` a rendu
`category "Chapters": 0 page(s)` en zéro seconde, sans erreur. La
catégorie **n'existe pas** : MediaWiki répond une liste vide pour une
catégorie inexistante, exactement comme pour une catégorie vide. L'échec
est donc **silencieux**, et l'exemple donné par le workflow lui-même
(`e.g. Chapters, Humans`) était faux depuis le début.

Le relevé de structure (`docs/audits/fandom-structure-*.json`, 2 641
catégories réelles) fait autorité. Les noms utiles :

| Type visé       | Catégorie réelle         | Pages | Sous-cat. |
| --------------- | ------------------------ | ----: | --------: |
| `manga-chapter` | **`One Piece Chapters`** |     0 |         5 |
| `anime-episode` | **`Episodes`**           |     0 |         8 |
| `character`     | **`Characters`**         |     0 |        12 |
| `character`     | `Humans`                 |  1051 |         4 |
| `devil-fruit`   | `Devil Fruits`           |     6 |         7 |
| `crew`          | `Pirate Crews`           |     8 |         4 |
| `arc`           | `Story Arcs`             |    34 |         1 |
| `volume`        | `One Piece Volumes`      |   116 |         1 |
| `location`      | `Locations`              |     4 |        21 |

**La colonne « Pages » explique la profondeur.** La plupart des
catégories utiles ne contiennent **aucune page en direct** : tout est
dans les sous-catégories. `One Piece Chapters` en a cinq, `Episodes`
huit, `Locations` vingt et une. Sous la profondeur nécessaire, le crawl
renvoie 0 sans rien dire : d'où `depth` par défaut à 3.

Trois types n'ont **aucune catégorie rattachée** dans le relevé :
`saga`, `organization`, `technique`. Ils devront être peuplés autrement
(depuis les pages qui les référencent, ou à la main).

### Ordre recommandé

1. `Chapters`: l'ancre de presque tout
2. `Episodes` : pour les entités anime-only
3. `Volumes`, `Movies` si nécessaires
4. puis les sujets : `Devil Fruits`, `Humans`, `Crews`, …

### La frontière : `--skip-known` et le registre

`skip_known` s'appuie sur `data/import/fandom-pages.json`, **commité par
la PR d'import**.

Jusqu'au 2026-08-27 ce registre était **lu et jamais écrit** : trois
entrées face à 881 entités importées. `--skip-known` ne sautait donc
rien, et chaque run borné refetchait les mêmes `limit` premières pages
de la catégorie : la frontière était un no-op, et l'intention (« deux
runs successifs avancent ») n'était vraie que dans le commentaire du
code. Tout run qui **stage** réécrit désormais le registre
(`recordImports`), avec le `revid` de la révision effectivement lue.

Deux conséquences opérationnelles :

- **Une PR à la fois.** Le registre n'avance qu'une fois la PR d'import
  mergée. Deux runs lancés avant repartent du même point et se marchent
  dessus.
- **Le premier run d'une catégorie déjà partiellement importée se
  lance SANS `skip_known`.** Les 406 chapitres et 400 épisodes déjà au
  corpus ne sont pas au registre : un premier passage les remappe (les
  fichiers d'entité existants ne sont jamais écrasés, cf. `emit.ts`) et
  les **inscrit**, ce qui donne au registre de vraies `pageId` et
  `lastRevId` plutôt qu'une provenance reconstituée. Les runs suivants
  passent `skip_known` et avancent.

Une entrée est écrite même quand le fichier d'entité a été **sauté
parce qu'il existait déjà** : c'est exactement ce que ce saut veut dire,
« cette page est importée », et le registre est la seule mémoire de
ce fait (aucun fichier d'entité ne porte sa provenance Fandom).

## Le pont arc → chapitres n'existe pas dans le wikitext

Relevé du 2026-08-27 (`docs/audits/fandom-structure-2026-08-27.json`,
25 pages échantillonnées par gabarit : la profondeur des formes, pas le
nombre de transclusions).

J'avais lancé l'import des arcs en annonçant qu'il débloquerait le
dialogue de progression. Il ne l'a pas fait : 5 `since` sur 51, 0
`arc_number`, 0 relation. Le relevé dit **pourquoi**, et ce n'est pas
un défaut du mapper.

`Arc Box` porte bien les trois champs qu'il faudrait :

| champ     | remplissage | valeurs distinctes / 25 |
| --------- | ----------- | ----------------------- |
| `episode` | 0,92        | **3**                   |
| `chapter` | 0,72        | **4**                   |
| `vol`     | 0,72        | **3**                   |

Trois valeurs distinctes sur vingt-cinq arcs, et les exemples les
nomment : `64-67, 4 episodes`, `-, episodes`, **`auto`**. Comparaison
qui tranche : `Volume Box.chapters` affiche **25 distinctes sur 25**
(`100 - 108`, `109 - 117`). Quand une plage est réellement écrite dans
le wikitext, chaque page a la sienne.

Autrement dit les plages d'arcs sont **calculées par un module Lua à
l'expansion du gabarit**. Elles n'existent pas dans le wikitext brut,
donc `action=parse&prop=wikitext` ne les verra jamais, quel que soit le
mapper.

Les deux autres portes sont fermées aussi :

- **`Chapter Box` n'a aucun champ d'arc.** Ni `Episode Box`. Le pont
  n'existe pas non plus du côté source.
- **Les pages d'arc n'ont aucune wikitable** (`structure.tables` est
  vide sur les 25 pages) : les titres de section sont `Arc Navigation`,
  `Summary`, `Story Impact`… Il n'y a pas de liste de chapitres à lire.

### Ce qui EST disponible

- **L'ordre des arcs.** `prev` / `next` sont des wikiliens littéraux
  (18-19 distincts sur 25), et `prev anime` / `next anime` donnent la
  chaîne côté anime, filler compris. De quoi établir `arc_number` sans
  aucune plage.
- **Le pont volume → chapitres**, littéral et complet
  (`Volume Box.chapters`, 100 % rempli). 115 volumes.
- **`Episode Box.chapter`** (`Chapter 432 (p. 2-19)`) : le pont
  épisode → chapitre, mais rempli à **0,16** seulement.

### La seule voie vers les plages : l'HTML rendu

`action=parse&prop=text` renvoie le gabarit **expansé** : les plages y
sont écrites. C'est faisable, mais ça change le substrat d'extraction
(HTML rendu au lieu de wikitext) pour ce mapper. Tranché par ADR-119
(arcs), puis étendu au chapitre par ADR-120.

## Le substrat rendu, et où il s'arrête (ADR-119, ADR-120)

Deux substrats coexistent. Le wikitext reste le défaut ; l'HTML rendu
est un repli pour les valeurs **calculées à l'expansion du gabarit**,
que `prop=wikitext` ne peut pas voir par construction.

Ce n'est pas une préférence, c'est un comptage. Après un crawl
wikitext complet de 1193 pages de chapitres :

| champ            |                         wikitext | rendu (5 pages échantillonnées) |
| ---------------- | -------------------------------: | ------------------------------: |
| `part-of-volume` |                         1 / 1193 |                           5 / 5 |
| `adapted-by`     |                         0 / 1193 |                           5 / 5 |
| `released_at`    | 10 / 1193 (tous semés à la main) |                           5 / 5 |
| `page_count`     |                       251 / 1193 |                           5 / 5 |

Commandes :

```
bun run import:fandom render "Chapter 1044" --out docs/audits/rendered
bun run import:fandom arc-edges  --category "Story Arcs" --stage
bun run import:fandom chapter-render --from 1 --to 200 --limit 200 --stage
```

`chapter-render` fait **une requête rendue par chapitre**. Il est donc
découpé en tranches (`--from` / `--to` / `--limit`) et tourne via le
workflow `fandom-chapter-render`, jamais sur 1193 pages d'un coup.

### L'exception nommée à « les clés existantes gagnent »

`stageToLocal` fusionne les traductions en faisant gagner les clés
existantes, y compris sous `--overwrite`. La règle protège une
traduction humaine et elle a raison, mais elle ne distingue pas une
traduction humaine d'un **placeholder semé par le projet**.

`isSeededChapterTitle` reconnaît cette forme-là et elle seule : le mot
`Chapter` suivi du numéro du chapitre. Tout le reste est le travail de
quelqu'un et n'est pas touché.

## Mapper coverage (ADR-079 + ADR-109)

`import:fandom <kind> "<Page>" [--stage]` runs one mapper on one page;
`import:fandom crawl --category "<Category>"` auto-detects the box.

| Kind           | Infobox          | Entity type     | Fields mapped/ignored/unmapped |
| -------------- | ---------------- | --------------- | ------------------------------ |
| `chapter`      | Chapter Box      | `manga-chapter` | 5/0/7                          |
| `character`    | Char Box         | `character`     | 18/0/12                        |
| `episode`      | Episode Box      | `anime-episode` | 6/1/36                         |
| `volume`       | Volume Box       | `volume`        | 4/0/1                          |
| `devil-fruit`  | Devil Fruit Box  | `devil-fruit`   | 9/4/0                          |
| `crew`         | Crew Box         | `crew`          | 10/3/0                         |
| `ship`         | Ship Box         | `ship`          | 11/4/0                         |
| `organization` | Organization Box | `organization`  | 16/2/0                         |
| `weapon`       | Weapon Box       | `weapon`        | 10/2/0                         |
| `arc`          | Arc Box          | `arc`           | 15/3/0                         |

Counts are against the 2026-08-27 survey's field inventory
(`docs/audits/fandom-structure-2026-08-27.json`). "ignored" means
DELIBERATELY not mapped: Fandom presentation params (`colorscheme`,
`backcolor`, `switchAM`, infobox header overrides) and image params,
which ADR-107 forbids ingesting. A field the schema has no home for is
neither mapped nor ignored in the entity: it is emitted as a **warning**
naming the gap, so nothing is silently invented.

Categories to feed the `fandom-import` workflow (all nest their
articles one or two levels down, hence `depth: 2`):

| Kind                                   | Category input           | Pages + subcats                  |
| -------------------------------------- | ------------------------ | -------------------------------- |
| `devil-fruit`                          | `Devil Fruits`           | 6 + 7 subcats                    |
| `crew`                                 | `Pirate Crews`           | 8 + 4 subcats                    |
| `ship`                                 | `Ships`                  | 21 + 7 subcats                   |
| `organization`                         | `Groups`                 | 13 + 15 subcats (there is **no** |
| "Organizations" category on this wiki) |                          |                                  |
| `weapon`                               | `Swords`, then `Weapons` | 47 + 1, 12 + 12 subcats          |
| `arc`                                  | `Story Arcs`             | 34 + 1 subcat                    |

**Islands are the remaining big gap**: Island Box, 414 pages. It needs
a location-modelling ADR first (ADR-109 §scope) and is not a mapper
task.

## `data-sync`: one period, fact by fact (ADR-147)

```sh
bun run data-sync \
  [--days N | --since ISO]  # default 1 day, at most 85
  [--behind]                # every page behind Fandom, in place of a period
  [--write]                 # the same pages, written to /data
  [--out DIR]               # default packages/importers/reports/
```

Without `--write` it writes one report (`data-sync.json`) and nothing in
`/data`. A week
takes about 25 seconds, 80 days about a minute and a half. The wiki keeps
its feed of changes 90 days, hence the limit.

1. **Read.** `list=recentchanges` for the period, articles and templates.
   Only the pages of the ledger are kept, matched by title and by page id,
   so a rename is seen. A « … Tabs Top » template counts for its article.
2. **Compare.** The page as it was imported (the ledger's `lastRevId`, or
   the revision before the period's first change), the page now, and our
   entity. Both revisions go through today's mapper, so a mapper that
   learned a field does not pass for an edit, and a value corrected here
   is not reported because Fandom still disagrees. Values a human settled
   (`decisions/`) are left out and counted.
3. **Look for new units.** The five titles after our last chapter and our
   last episode are asked for by name. The rendered page gives the date.
4. **Sort.** Flagged is judged first:

| Level    | What goes there                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| flagged  | a fact cited to a unit unreleased or out for less than 14 days, a value that contradicts ours, a page renamed             |
| applied  | a chapter or episode out and titled; a bounty higher and later than all of ours, cited to a unit out for 14 days or more  |
| proposed | everything else: corrections, withdrawals, links, any fact dated before the entity's first appearance, any fact not dated |

What is applied alone only ever **adds**. It never replaces or removes a
value, never moves a first appearance, and waits for a human as soon as
the page dropped a value in the same edit, or we changed the one it
replaces. The rules are in
`data/import/sync-rules.json`: a new one enters once a human accepted
about 150 of its proposals.

A page the run could not judge (deleted, merged into another, revision
hidden, infobox gone) is listed under « not judged », never passed over.
A value a mapper cannot read is in the report's `unread`.

### Writing: `--write` and the `data-sync` workflow (ADR-148)

`bun run data-sync --write` reads **every page behind Fandom**, not a
period: 80 calls compare the ledger's revisions with the live ones, and
the feed tells which « Tabs Top » templates moved. A day no run finished
comes back by itself. `--behind` does the same reading and writes nothing.

- What is applied alone goes into the entities, the rest into
  `review-queue/`. Merging the pull request accepts nothing of the queue.
- A page's revision moves on in the ledger only when none of its changes
  waits. Until then each run reads it again: an item the page took back
  leaves the queue, a recent spoiler becomes a proposal once its unit is
  14 days old, and an item that did not change is not rewritten.
- The queue keeps one item per subject. A second change on it, or an item
  `check:review` would refuse (a source we do not hold), is listed as not
  written and comes back at the next run.
- A run writes nothing when Fandom refuses it, or when more than 5 % of
  the pages we follow would change or could not be judged. What already
  waits in the queue does not count.
- A page never imported (12 on 2026-12-29, the main characters among them)
  is compared with nothing, so all it says that we lack is proposed.
- A unit still to come is only named in the pull request: the queue is
  made of files beside an entity, and it has none yet.

`.github/workflows/data-sync.yml` runs it, by hand only, from `main`. It
checks the data, replaces the branch `import/data-sync` and opens or updates its
one draft pull request, in the dashboard's queue (`via-dashboard`,
`import`), or closes it when Fandom took everything back. It stops if the
branch holds someone else's commit: merge the pull request, or close it
and delete the branch. Each run puts the pull request back to draft,
because a push of GitHub Actions starts no CI: marking it ready does.

GitHub Actions may open a pull request only if the repository allows it
(Settings, Actions, General, « Allow GitHub Actions to create and approve
pull requests ») or if the secret `IMPORT_PR_TOKEN` exists. Without
either, the run pushes the branch, fails and gives the link to open it.

Known limits: an edit of a « Tabs Top » template older than the feed (90
days) is not seen; an episode has no stored date, so its age is told by
its rank; a text corrected in one language has no decision of its own to
reject it yet, and one the page removed is not reported; a rename waits
until the page's title is changed by hand in `fandom-pages.json`.

## `fandom:updates`

```sh
bun run -F @onepiece-wiki/importers fandom:updates [--out DIR]
```

Reads the ADR-081 ledger `data/import/fandom-pages.json`, queries
`action=query&prop=revisions&rvprop=ids|timestamp&redirects=1` in
batches of 50 titles, and emits `fandom-updates.json`:

```json
{
  "generatedAt": "…",
  "counts": { "unchanged": 0, "changed": 0, "redirected": 0, "missing": 0 },
  "entries": [
    {
      "pageTitle": "Monkey D. Luffy",
      "entityId": "character:monkey-d-luffy",
      "lastImportedRev": 100,
      "lastImportedAt": "…",
      "currentRev": 150,
      "currentAt": "…",
      "status": "changed"
    }
  ]
}
```

Statuses: `unchanged` (live revid ≤ imported revid), `changed` (moved
past it, or never imported), `redirected` (canonical title now
redirects: `redirectTarget` carries the new title), `missing` (page
gone). A human summary of every non-unchanged entry prints to stdout.

Exit codes: this is a reporting tool, a **successful run exits 0
regardless of the statuses found** (changed pages are work to queue,
not a failure). Bad flags or errors (e.g. no egress) exit `1`.

## Network / egress caveat

No command reaches `onepiece.fandom.com` (ADR-150): they stop with a
message that says why instead of a stack trace. Fetching
the copy needs `s3.amazonaws.com`. All tests run on recorded/hand-crafted
fixtures: zero network.

## Licensing rules (ADR-107, ADR-150)

Fandom text is CC-BY-SA. We ingest **facts** (not copyrightable) into
structured JSON: infobox metadata, numbers, titles, source refs.
We do **not** commit Fandom prose (narratives are written fresh) and
we do **not** import Fandom image files (rights unclear: images go
through the upload flow with per-file licensing). The analyze/updates
reports contain only structural metadata (template/field/category
names, revision ids) and are gitignored build artifacts anyway. The
review queue holds the same kind of pointer: a page, a revision and the
value it states, never its words (ADR-140).

## Extending

- **New mapper**: export its `*_INFOBOX_NAMES` + `*_HANDLED_PARAMS`
  (and `*_IGNORED_PARAMS` if it deliberately skips fields) and add it
  to `INFOBOX_MAPPERS` in `src/fandom/analyze.ts`, `BOX_TO_KIND` +
  `MapperKind` in `src/fandom/crawl.ts`, and `MAPPER_KINDS` in
  `src/cli/import-fandom.ts`. Keep the handled list in sync with the
  mapper's `get(...)` calls. Shared "* Box" decoding (the `jname`/
  `rname` locale pair, `first` source refs, `<br>`/`;`/`----`
  splitting, vocabulary matching, wikilink → relation resolution)
  lives in `src/fandom/box.ts`: reuse it rather than re-deriving it.
- **A main character's box is not on their page**: « Nico Robin » opens
  on `{{Nico Robin Tabs Top}}` and the Char Box is in that template.
  `fetchWithInfobox` (`src/fandom/tabs-top.ts`) joins the two; a new
  command that maps a page fetches it that way. The registry keeps the
  article's revision alone: `fandom:updates` does not report an edit of
  the template (a new bounty), `data-sync` does.
- **New category correspondence**: add a row to
  `CATEGORY_ENTITY_TYPES` in `src/fandom/analyze.ts` (data maintained
  in code: the report tells you which categories need it).

## Un crawl n'est jamais jeté

L'ordre des étapes du workflow est **stage → push → validate → PR**, et
c'est délibéré (ADR-116). Le crawl est l'artefact cher : dix minutes de
requêtes throttlées à 1 req/s qu'on ne rejoue pas pour rien. Il atteint
donc une branche **avant** que quoi que ce soit ait le droit de le juger.

La validation tourne ensuite avec `continue-on-error: true` : son verdict
est écrit dans le résumé du run et dans le corps de la PR, mais il ne
fait pas échouer le job.

**Si la validation échoue, corrige le fichier fautif sur la branche
d'import : ne relance pas le crawl.** Le relancer dépenserait dix
minutes de plus pour retomber exactement sur le même fichier.

Historique de la règle : le run 8 a mappé 398 chapitres et les a tous
perdus parce que `manga-chapter/0.json` violait `number` min 1 (le
chapitre 0 existe : one-shot prologue de _Strong World_). Les runs 3-5
étaient morts de la même façon, sur une permission de PR. Quatre runs
perdus avant que l'ordre des étapes soit corrigé plutôt que ses symptômes.
