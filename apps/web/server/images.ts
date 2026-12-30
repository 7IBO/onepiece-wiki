/**
 * What pages show of the `image` entities (docs/IMAGES.md, ADR-152).
 * Every image goes through this module, so two rules hold everywhere:
 * the address of a picture leaves the server only once its chapter is
 * reached (at a page's first sight, for a reader who gave no position),
 * and one switch (`workImagesShown`) sends none at all.
 */
import type { ValidatedCatalogue } from '@onepiece-wiki/schema-engine';
import { workImagesShown } from '../src/lib/images.ts';
import * as db from './db.ts';
import type { EntityRow, RelationRow } from './db.ts';
import {
  edgeEnded,
  entryOf,
  isEdgeVisible,
  isEntityVisible,
  isSensitiveValueOpen,
} from './entry.ts';
import { arrivalOrder } from './order.ts';
import { axisPointOf, cursorActive, type ProgressCursor } from './progress.ts';
import { lastRawValue, rawPropertyEntries, visibleRawEntries } from './values.ts';
import type { EntityChip, Locale } from './views.ts';

export const LIVE_ACTION_SCOPE = 'live_action';
const IMAGE_TYPE = 'image';
const DEPICTED_BY = 'depicted-by';
/** What a page puts forward first when several images show it. */
const ROLE_PRIORITY: Readonly<Record<string, number>> = {
  primary_portrait: 0,
  cover: 1,
  group_photo: 2,
  secondary_portrait: 3,
};
/** The band at the foot of a page is a glance: a crew of a hundred does not send a hundred images. */
const PAGE_IMAGES_MAX = 24;

/** A spoiler-checked image; its size in pixels is null when not declared. */
export type ImageView = {
  readonly url: string;
  readonly alt: string;
  /** What kind of picture it is (`depiction-roles`): a cover is shown whole, a portrait is cropped. */
  readonly role: string | null;
  readonly width: number | null;
  readonly height: number | null;
  /** The hue of its background: the page it opens takes it, so the image melts into the band. */
  readonly hue: number | null;
};

/** An image with all its window says: what it shows, from when, whose it is, where it was taken. */
export type PageImageView = ImageView & {
  readonly shows: EntityChip;
  /** The chapter or episode the image is shown from. */
  readonly since: EntityChip | null;
  readonly attribution: string | null;
  readonly rightsHolder: string | null;
  /** Where in the work it comes from: a cover, a still of the anime. */
  readonly origin: string | null;
  readonly sourceUrl: string | null;
};

/** One line of the credits page: a rights holder, and the site their images were taken from. */
export type ImageCreditView = {
  readonly rightsHolder: string;
  readonly source: string | null;
};

type Depiction = {
  readonly image: EntityRow;
  readonly view: ImageView;
  readonly since: string;
};

/** An image has no page of its own: its credit is in the window of the pages it shows on. */
export function hasPublicPage(type: string): boolean {
  return type !== IMAGE_TYPE;
}

function textOf(image: EntityRow, property: string): string | null {
  const value = lastRawValue(image, property);
  return typeof value === 'string' && value !== '' ? value : null;
}

/** Read without the position: the size of a file the reader may see tells nothing more. */
function numberOf(image: EntityRow, property: string): number | null {
  const value = lastRawValue(image, property);
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function imageView(
  image: EntityRow,
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
  locale: Locale,
  fallbackAlt: string,
  role: string | null,
): ImageView | null {
  const url = visibleRawEntries(image, 'url', cat, cursor).at(-1)?.['value'];
  if (typeof url !== 'string' || url === '') return null;
  const altKey = rawPropertyEntries(image, 'alt_text_key')[0]?.['value_key'];
  return {
    url,
    alt: typeof altKey === 'string'
      ? db.getTranslation(locale, altKey) ?? fallbackAlt
      : fallbackAlt,
    role,
    width: numberOf(image, 'image_width'),
    height: numberOf(image, 'image_height'),
    hue: numberOf(image, 'image_hue'),
  };
}

/**
 * A reader who gave no position is shown a page as it first appears, so
 * its image too: a later look in the list of everyone would tell a new
 * reader the story. Null when nothing dates the page.
 */
export function sightOf(id: string, cursor: ProgressCursor): ProgressCursor | null {
  if (cursorActive(cursor)) return cursor;
  const sight = axisPointOf(entryOf(id) ?? id);
  return sight === null ? null : { manga: 0, anime: 0, [sight.axis]: sight.n };
}

/** The later of an image's two dates: both must be reached. */
function laterOf(since: string, linkSince: string | null): string {
  const own = axisPointOf(since);
  const link = axisPointOf(linkSince);
  return linkSince !== null && own?.axis === link?.axis && (link?.n ?? 0) > (own?.n ?? 0)
    ? linkSince
    : since;
}

/**
 * The images of an entity the reader may see, best first: the scope
 * steers the origin (live action or not), then the role ranks them.
 */
function depictionsOf(
  id: string,
  edges: readonly RelationRow[],
  cat: ValidatedCatalogue,
  reader: ProgressCursor,
  scope: string | null,
  locale: Locale,
  name: string,
): readonly Depiction[] {
  const cursor = workImagesShown() ? sightOf(id, reader) : null;
  if (cursor === null) return [];
  const found: (Depiction & { readonly rank: number; })[] = [];
  for (const edge of edges) {
    if (edge.relation_type !== DEPICTED_BY) continue;
    // Dated by a volume or an SBS, an image waits for all it covers, like a sensitive value.
    const linkSince = edge.since_source;
    if (linkSince !== null && !isSensitiveValueOpen(linkSince, cursor)) continue;
    const image = db.getEntityById(edge.target_entity_id);
    if (image === null) continue;
    const since = textOf(image, 'spoiler_since');
    if (since === null || !isSensitiveValueOpen(since, cursor)) continue;
    const role = roleOf(edge);
    const view = imageView(image, cat, cursor, locale, name, role);
    if (view === null) continue;
    const live = textOf(image, 'source_origin') === LIVE_ACTION_SCOPE;
    const wrongScope = live !== (scope === LIVE_ACTION_SCOPE) ? 10 : 0;
    found.push({
      image,
      view,
      since: laterOf(since, linkSince),
      rank: wrongScope + (role === null ? 5 : ROLE_PRIORITY[role] ?? 4),
    });
  }
  // Of two portraits, the one of the later chapter is how the reader knows them now.
  const at = (item: Depiction): number => axisPointOf(item.since)?.n ?? 0;
  return found.sort((a, b) => a.rank - b.rank || at(b) - at(a));
}

function roleOf(edge: RelationRow): string | null {
  const role = edge.qualifiers?.['role'];
  return typeof role === 'string' ? role : null;
}

/** The image a card, a row or the top of a page shows; null draws the coloured tile. */
export function resolveEntityImage(
  id: string,
  edges: readonly RelationRow[],
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
  scope: string | null,
  locale: Locale,
  name: string,
): ImageView | null {
  return depictionsOf(id, edges, cat, cursor, scope, locale, name)[0]?.view ?? null;
}

/** The links whose other end lends its face to a page (ADR-091: absent, no face). */
const FACE_LINKS: ReadonlySet<string> = new Set(['member-of.inverse', 'ate-fruit.inverse']);
const LEADERS: ReadonlySet<string> = new Set(['captain', 'leader']);
const FACES_MAX = 3;

/**
 * The faces a card shows for a page that has no image of its own: a
 * crew's members, its captain first where the data names one, a fruit's
 * eater. Only those there at the reader's position; at the page's first
 * sight, for one who gave none. One member alone, who does not lead,
 * would pass for the captain: the card keeps the name.
 */
export function facesOf(
  id: string,
  edges: readonly RelationRow[],
  cat: ValidatedCatalogue,
  reader: ProgressCursor,
  locale: Locale,
): readonly ImageView[] {
  const links = edges.filter((edge) => FACE_LINKS.has(edge.relation_type));
  const cursor = links.length > 0 && workImagesShown() ? sightOf(id, reader) : null;
  if (cursor === null) return [];
  const rank = (edge: RelationRow): number => LEADERS.has(roleOf(edge) ?? '') ? 0 : 1;
  const order = links
    .filter((edge) => isEdgeVisible(edge, cursor) && !edgeEnded(edge, cursor))
    .sort((a, b) =>
      rank(a) - rank(b) || arrivalOrder(a.since_source) - arrivalOrder(b.since_source)
    );
  const faces: ImageView[] = [];
  let led = false;
  for (const edge of order) {
    const target = edge.target_entity_id;
    const face = resolveEntityImage(
      target,
      db.listRelationsFrom(target),
      cat,
      cursor,
      null,
      locale,
      '',
    );
    if (face === null) continue;
    faces.push(face);
    led ||= rank(edge) === 0 || edge.relation_type !== 'member-of.inverse';
    if (faces.length === FACES_MAX) break;
  }
  return led || faces.length > 1 ? faces : [];
}

type PageImagesInput = {
  readonly page: { readonly chip: EntityChip; readonly edges: readonly RelationRow[]; };
  /** The entities whose portrait the page also shows: its crew, its fruit. */
  readonly linked: readonly EntityChip[];
  readonly cat: ValidatedCatalogue;
  readonly cursor: ProgressCursor;
  readonly scope: string | null;
  readonly locale: Locale;
  readonly chip: (id: string) => EntityChip | null;
};

/** The images of a page, its own first, then one for each entity it shows beside. */
export function pageImages(input: PageImagesInput): readonly PageImageView[] {
  if (!workImagesShown()) return [];
  const { cat, cursor, scope, locale } = input;
  const out = new Map<string, PageImageView>();
  const add = (shows: EntityChip, depiction: Depiction): void => {
    const { image, view } = depiction;
    if (out.has(view.url) || out.size >= PAGE_IMAGES_MAX) return;
    const origin = textOf(image, 'source_origin');
    out.set(view.url, {
      ...view,
      shows,
      since: input.chip(depiction.since),
      attribution: textOf(image, 'attribution'),
      rightsHolder: textOf(image, 'rights_holder'),
      origin: origin === null ? null : originLabel(cat, origin, locale),
      sourceUrl: textOf(image, 'source_url'),
    });
  };
  const own = depictionsOf(
    input.page.chip.id,
    input.page.edges,
    cat,
    cursor,
    scope,
    locale,
    input.page.chip.name,
  );
  for (const depiction of own) add(input.page.chip, depiction);
  for (const chip of input.linked) {
    const row = db.getEntityById(chip.id);
    if (row === null || !isEntityVisible(row, cursor)) continue;
    const edges = db.listRelationsFrom(row.id).filter((edge) => isEdgeVisible(edge, cursor));
    const first = depictionsOf(row.id, edges, cat, cursor, scope, locale, chip.name)[0];
    if (first !== undefined) add(chip, first);
  }
  return [...out.values()];
}

function originLabel(cat: ValidatedCatalogue, origin: string, locale: Locale): string {
  const labels = cat.vocabularies.get('source-origins')?.values[origin]?.labels;
  return labels?.[locale] ?? labels?.['en'] ?? origin;
}

function siteOf(url: string | null): string | null {
  return url !== null && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : null;
}

/** The chapters of the first volume: what anyone who opens the series sees first. */
const FIRST_VOLUME: ProgressCursor = { manga: 8, anime: null };

/**
 * The home's image: the cover of the last volume the reader has read
 * through, the first one's before that or without a position.
 */
export function homeImage(
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
  locale: Locale,
  nameOf: (n: number) => string,
): ImageView | null {
  if (!workImagesShown()) return null;
  return lastCover(cat, cursorActive(cursor) ? cursor : FIRST_VOLUME, locale, nameOf)
    ?? lastCover(cat, FIRST_VOLUME, locale, nameOf);
}

function lastCover(
  cat: ValidatedCatalogue,
  at: ProgressCursor,
  locale: Locale,
  nameOf: (n: number) => string,
): ImageView | null {
  let best: { readonly n: number; readonly view: ImageView; } | null = null;
  for (const row of db.listEntitiesByType('volume')) {
    const n = Number(row.slug);
    if (Number.isNaN(n) || (best !== null && best.n > n)) continue;
    const edges = db.listRelationsFrom(row.id);
    const view = resolveEntityImage(row.id, edges, cat, at, null, locale, nameOf(n));
    if (view !== null) best = { n, view };
  }
  return best?.view ?? null;
}

/** Read over the whole base, and never counted: a number would tell how much is still to come. */
export function buildImageCredits(): readonly ImageCreditView[] {
  if (!workImagesShown()) return [];
  const lines = new Map<string, ImageCreditView>();
  for (const image of db.listEntitiesByType(IMAGE_TYPE)) {
    const rightsHolder = textOf(image, 'rights_holder');
    if (rightsHolder === null) continue;
    const source = siteOf(textOf(image, 'source_url'));
    lines.set(JSON.stringify([rightsHolder, source]), { rightsHolder, source });
  }
  return [...lines.values()].sort((a, b) => a.rightsHolder.localeCompare(b.rightsHolder));
}
