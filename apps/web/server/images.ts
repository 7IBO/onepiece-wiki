/**
 * What pages show of the `image` entities (docs/IMAGES.md, ADR-152).
 * Every image goes through this module, so two rules hold everywhere:
 * the address of a picture leaves the server only for a reader who has
 * reached it, and one switch (`workImagesShown`) sends none at all.
 */
import type { ValidatedCatalogue } from '@onepiece-wiki/schema-engine';
import { workImagesShown } from '../src/lib/images.ts';
import * as db from './db.ts';
import type { EntityRow, RelationRow } from './db.ts';
import { isEdgeVisible, isEntityVisible } from './entry.ts';
import { isSourceVisible, type ProgressCursor } from './progress.ts';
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
  readonly license: string | null;
  readonly sourceUrl: string | null;
};

/** One line of the credits page: a source and a rights holder, with how many images they stand for. */
export type ImageCreditView = {
  readonly rightsHolder: string;
  readonly source: string | null;
  readonly license: string | null;
  readonly count: number;
};

type Depiction = {
  readonly image: EntityRow;
  readonly edge: RelationRow;
  readonly view: ImageView;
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
 * The images of an entity the reader may see, best first: the scope
 * steers the origin (live action or not), then the role ranks them.
 */
function depictionsOf(
  edges: readonly RelationRow[],
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
  scope: string | null,
  locale: Locale,
  name: string,
): readonly Depiction[] {
  if (!workImagesShown()) return [];
  const found: (Depiction & { readonly rank: number; })[] = [];
  for (const edge of edges) {
    if (edge.relation_type !== DEPICTED_BY || !isSourceVisible(edge.since_source, cursor)) continue;
    const image = db.getEntityById(edge.target_entity_id);
    if (image === null) continue;
    const since = textOf(image, 'spoiler_since');
    if (since !== null && !isSourceVisible(since, cursor)) continue;
    const role = roleOf(edge);
    const view = imageView(image, cat, cursor, locale, name, role);
    if (view === null) continue;
    const live = textOf(image, 'source_origin') === LIVE_ACTION_SCOPE;
    const wrongScope = live !== (scope === LIVE_ACTION_SCOPE) ? 10 : 0;
    found.push({
      image,
      edge,
      view,
      rank: wrongScope + (role === null ? 5 : ROLE_PRIORITY[role] ?? 4),
    });
  }
  return found.sort((a, b) => a.rank - b.rank);
}

function roleOf(edge: RelationRow): string | null {
  const role = edge.qualifiers?.['role'];
  return typeof role === 'string' ? role : null;
}

/** The image a card, a row or the top of a page shows; null draws the coloured tile. */
export function resolveEntityImage(
  edges: readonly RelationRow[],
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
  scope: string | null,
  locale: Locale,
  name: string,
): ImageView | null {
  return depictionsOf(edges, cat, cursor, scope, locale, name)[0]?.view ?? null;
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
    const { image, edge, view } = depiction;
    if (out.has(view.url) || out.size >= PAGE_IMAGES_MAX) return;
    const since = edge.since_source ?? textOf(image, 'spoiler_since');
    const license = textOf(image, 'license');
    out.set(view.url, {
      ...view,
      shows,
      since: since === null ? null : input.chip(since),
      attribution: textOf(image, 'attribution'),
      rightsHolder: textOf(image, 'rights_holder'),
      license: license === null ? null : licenseLabel(cat, license, locale),
      sourceUrl: textOf(image, 'source_url'),
    });
  };
  const own = depictionsOf(input.page.edges, cat, cursor, scope, locale, input.page.chip.name);
  for (const depiction of own) add(input.page.chip, depiction);
  for (const chip of input.linked) {
    const row = db.getEntityById(chip.id);
    if (row === null || !isEntityVisible(row, cursor)) continue;
    const edges = db.listRelationsFrom(row.id).filter((edge) => isEdgeVisible(edge, cursor));
    const first = depictionsOf(edges, cat, cursor, scope, locale, chip.name)[0];
    if (first !== undefined) add(chip, first);
  }
  return [...out.values()];
}

function licenseLabel(cat: ValidatedCatalogue, license: string, locale: Locale): string {
  const labels = cat.vocabularies.get('image-licenses')?.values[license]?.labels;
  return labels?.[locale] ?? labels?.['en'] ?? license;
}

function siteOf(url: string | null): string | null {
  return url !== null && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : null;
}

/** Counted over the whole base: how many images a source gave tells nothing of the story. */
export function buildImageCredits(
  cat: ValidatedCatalogue,
  locale: Locale,
): readonly ImageCreditView[] {
  if (!workImagesShown()) return [];
  const lines = new Map<string, ImageCreditView>();
  for (const image of db.listEntitiesByType(IMAGE_TYPE)) {
    const rightsHolder = textOf(image, 'rights_holder') ?? textOf(image, 'attribution');
    if (rightsHolder === null) continue;
    const source = siteOf(textOf(image, 'source_url'));
    const license = textOf(image, 'license');
    const key = JSON.stringify([rightsHolder, source, license]);
    lines.set(key, {
      rightsHolder,
      source,
      license: license === null ? null : licenseLabel(cat, license, locale),
      count: (lines.get(key)?.count ?? 0) + 1,
    });
  }
  return [...lines.values()].sort((a, b) => b.count - a.count);
}
