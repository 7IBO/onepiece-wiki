/**
 * A character of the copy, held back until the story names them.
 *
 * `mapCharacter` dates what a page does not date at the debut, which
 * tells a new reader who a masked figure is. Here the names come from a
 * table dated by hand (`data/import/character-names.json`), the page opens
 * at the first of them, and a fact is kept only when the page cites the
 * chapter that gives it. In doubt the fact is left out and reported.
 */
import { z } from 'zod';
import type { MapperEmit } from '../emit.ts';
import { slugify } from '../slug.ts';
import { CHARACTER_INFOBOX_NAMES, type CharacterMapContext, mapCharacter } from './character.ts';
import type { ParsedPage } from './client.ts';
import { buildQrefTable, cleanValue, findTemplate, parseQrefs } from './wikitext.ts';

const Chapter = z.string().regex(/^manga-chapter:[1-9]\d*$/);

export const CharacterNames = z.object({
  characters: z.array(z.object({
    /** The page's title in the wiki. */
    page: z.string().min(1),
    /** In the order told. The first opens the page and gives its address,
     *  so an address never says more than the reader knows. The last one
     *  that is not an alias is the name the page goes by. */
    names: z.array(z.object({
      text: z.string().min(1),
      since: Chapter,
      /** What that chapter shows, in our words. */
      why: z.string().min(1),
      alias: z.boolean().optional(),
    })).min(1),
    /** Properties and relations a human judged told too early by the page. */
    without: z.array(z.string()).optional(),
  })),
});
export type DatedCharacter = z.infer<typeof CharacterNames>['characters'][number];

export type DatedEmit = MapperEmit & { readonly warnings: readonly string[]; };

type Entry = { readonly since?: string; readonly [key: string]: unknown; };
type Edge = {
  readonly type: string;
  readonly target: string;
  readonly qualifiers?: { readonly since?: string; };
};

const BREAK = /<br\s*\/?>/i;
/** « [[A]];{{Qref}} [[B]] »: two values on one line. */
const BETWEEN_LINKS = /(\}\}|\]\];)\s*(?=\[\[)/g;
const COMMENT = /<!--[\s\S]*?-->/g;

function chapterOf(source: string | undefined): number | null {
  const n = /^manga-chapter:(\d+)$/.exec(source ?? '')?.[1];
  return n === undefined ? null : Number(n);
}

/** The first epithet, only when its own reference follows it: the mapper
 *  would date it by the first reference of the whole field. */
function citedEpithet(raw: string): string {
  const epithet = /^\s*\{\{\s*nihongo\s*\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}/i.exec(raw)?.[0];
  if (epithet === undefined) return '';
  const next = /^[;,\s]*(\{\{\s*qref\b(?:[^{}]|\{\{[^{}]*\}\})*\}\})/i.exec(
    raw.slice(epithet.length),
  );
  return next?.[1] === undefined ? '' : `${epithet}${next[1]}`;
}

/** A line that names one target and says nothing about it: « (disbanded) »,
 *  « (defected) » need an end date the page does not give. */
function plainLink(line: string): boolean {
  return (line.match(/\[\[/g) ?? []).length === 1 && !/\(/.test(cleanValue(line));
}

/** The infobox with only what can be dated, and the name the page opens on. */
function heldBack(page: ParsedPage, opensOn: string): ParsedPage | null {
  const box = findTemplate(page.wikitext, ...CHARACTER_INFOBOX_NAMES);
  if (box === null) return null;
  const params: Record<string, string> = {};
  for (const [key, raw] of Object.entries(box.named)) {
    const links = key === 'affiliation' || key === 'residence';
    const text = raw.replace(COMMENT, '');
    const lines = (links ? text.replace(BETWEEN_LINKS, '$1<br />') : text).split(BREAK)
      .filter((line) => !/noncanon/i.test(line));
    const kept = links ? lines.filter(plainLink) : lines;
    params[key] = kept.join('<br />');
  }
  params['ename'] = opensOn;
  params['alias'] = '';
  params['epithet'] = citedEpithet(params['epithet'] ?? '');
  const text = Object.entries(params).map(([key, value]) => `| ${key} = ${value}`).join('\n');
  // The article follows: it defines the references the box cites by name.
  return { ...page, wikitext: `{{Char Box\n${text}\n}}\n${page.wikitext}` };
}

/** The chapter that has told every occupation of the field; null when one
 *  is not dated. */
function lastCited(raw: string, page: ParsedPage): string | null {
  const table = buildQrefTable(page.wikitext);
  let last = 0;
  for (
    const part of raw.replace(BETWEEN_LINKS, '$1<br />').split(BREAK)
      .filter((p) => cleanValue(p) !== '')
  ) {
    const cited = parseQrefs(part, table).flatMap((s) => chapterOf(s.sourceId) ?? []);
    if (cited.length === 0) return null;
    last = Math.max(last, ...cited);
  }
  return last === 0 ? null : `manga-chapter:${last}`;
}

/** The names of the table, as the entity and its translations hold them. */
function namesOf(slug: string, dated: DatedCharacter): {
  readonly entries: readonly Entry[];
  readonly text: Readonly<Record<string, string>>;
} {
  const main = dated.names.findLast((name) => name.alias !== true) ?? dated.names[0]!;
  const text: Record<string, string> = {};
  const entries = dated.names.map((name) => {
    const key = `character.${slug}.name.${name === main ? 'common' : slugify(name.text)}`;
    text[key] = name.text;
    return { value_key: key, name_type: name === main ? 'common' : 'alias', since: name.since };
  });
  return { entries, text };
}

/** The first chapter an entity already in the base is dated by, or null. */
export type DatedBy = (entityId: string) => string | null;

/** A death or a doubt with no chapter stays undated: the site keeps it for
 *  a reader at the end. Alive says nothing, so it holds from the opening. */
function statusOf(entries: readonly Entry[], opens: string): readonly Entry[] {
  return entries.map((entry) => {
    if (entry['value'] === 'alive') return { ...entry, since: opens };
    const { since, ...bare } = entry;
    return entry['value'] === 'unknown' || chapterOf(since) === null ? bare : entry;
  });
}

/**
 * The entity of a character whose names are dated, or null when the page
 * has no infobox. `datedBy` tells whether a target has a date of its own:
 * without one it opens with the first page linked to it, so a link told
 * later than the character's own opening would give it away. A fruit is
 * dated by its first use, which is its eater's, and that dates the link.
 */
export function mapDatedCharacter(
  page: ParsedPage,
  dated: DatedCharacter,
  ctx: CharacterMapContext,
  datedBy: DatedBy,
): DatedEmit | null {
  const first = dated.names[0]!;
  const opens = chapterOf(first.since)!;
  const held = heldBack(page, first.text);
  const mapped = held === null ? null : mapCharacter(held, ctx);
  if (held === null || mapped === null) return null;

  const warnings = [...mapped.warnings];
  const slug = slugify(first.text);
  const names = namesOf(slug, dated);
  const properties: Record<string, unknown> = { name: names.entries };
  for (const [id, value] of Object.entries(mapped.entity.properties)) {
    if (id === 'name') continue;
    if (!Array.isArray(value)) {
      properties[id] = value;
      continue;
    }
    const all = value as readonly Entry[];
    const kept = (id === 'status' ? statusOf(all, first.since) : all).flatMap((entry) => {
      if (entry.since === undefined) return [entry];
      const at = chapterOf(entry.since);
      if (at === null) {
        warnings.push(`${id}: dated by ${entry.since} alone, left out`);
        return [];
      }
      return [at < opens ? { ...entry, since: first.since } : entry];
    });
    if (kept.length > 0) properties[id] = kept;
  }

  const occupation = properties['occupation'] as readonly Entry[] | undefined;
  if (occupation !== undefined) {
    const raw = findTemplate(held.wikitext, 'Char Box')?.named['occupation'] ?? '';
    const since = lastCited(raw, held);
    if (since === null) {
      delete properties['occupation'];
      warnings.push('occupation: one of them is not dated, left out');
    } else {
      const at = chapterOf(since)!;
      properties['occupation'] = occupation.map((entry) => ({
        ...entry,
        since: at < opens ? first.since : since,
      }));
    }
  }

  const edges = (mapped.entity.relations as readonly Edge[])
    .filter((edge) => dated.without?.includes(edge.type) !== true);
  const fruits = edges.filter((edge) => edge.type === 'ate-fruit').length;
  const relations = edges.flatMap((edge) => {
    const own = datedBy(edge.target);
    const since = edge.qualifiers?.since
      ?? (edge.type === 'ate-fruit' && fruits === 1 ? own ?? undefined : undefined);
    const at = chapterOf(since);
    if (since === undefined || at === null || (at > opens && own === null)) {
      warnings.push(`${edge.type} ${edge.target}: no date we can hold, left out`);
      return [];
    }
    return [{ ...edge, qualifiers: { since: at < opens ? first.since : since } }];
  });

  const common = `character.${slug}.name.common`;
  // `"Demon Bamboo" Vergo` comes without its first quote.
  const epithets = Object.entries(mapped.translations.en)
    .filter(([key]) => key.includes('.epithet.'))
    .map(([key, value]) => [key, value.replaceAll('"', '')] as const);
  const said = new Set(dated.names.map((name) => name.text));
  // « Big Mom » is already the name the page opens on.
  if (epithets.some(([, value]) => said.has(value))) delete properties['epithet'];
  const others = 'epithet' in properties ? Object.fromEntries(epithets) : {};
  for (const id of dated.without ?? []) delete properties[id];
  // The page's Japanese name is that of its title: kept for that name only.
  const whole = names.text[common] === page.title;
  const { ja, 'ja-latn': jaLatn } = mapped.translations;
  return {
    entity: { ...mapped.entity, properties, relations },
    translations: {
      en: { ...names.text, ...others },
      ...(whole && ja !== undefined ? { ja } : {}),
      ...(whole && jaLatn !== undefined ? { 'ja-latn': jaLatn } : {}),
    },
    warnings,
  };
}
