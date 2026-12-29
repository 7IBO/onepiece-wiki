/**
 * The next chapters and episodes. They are looked for by title, not in
 * the feed: a page is often created days before its unit comes out, and
 * a missed run would never see it again.
 */
import type { EmitTranslations, MapperEmit } from '../emit.ts';
import { isPlaceholderName } from '../fandom/box.ts';
import { enrichChapterFromRendered } from '../fandom/chapter-rendered.ts';
import { detectKind, type MapperKind } from '../fandom/crawl.ts';
import { readLatest } from '../fandom/history.ts';
import { parseRenderedInfobox } from '../fandom/rendered-box.ts';
import { parseLooseDate } from '../fandom/wikitext.ts';
import { unitOf, type Units, type Verdict } from './classify.ts';
import type { SyncInput } from './plan.ts';
import type { NumberedRule } from './rules.ts';

export type NewUnit = {
  readonly page: string;
  readonly pageId: number;
  readonly revision: number;
  readonly emit: MapperEmit;
  readonly verdict: Verdict;
};

/** A month of weekly units, so four missed weeks are still caught up. */
const LOOK_AHEAD = 5;

/** The date and page count are computed when the page is rendered: the
 *  wikitext never has them. */
function renderedProperties(kind: MapperKind, html: string): Readonly<Record<string, unknown>> {
  if (kind === 'chapter') return enrichChapterFromRendered(html)?.properties ?? {};
  const raw = parseRenderedInfobox(html).get('Airdate');
  const date = raw === undefined ? null : parseLooseDate(raw);
  return date === null ? {} : { released_at: { value: date, territory: 'jp' } };
}

function releaseDate(emit: MapperEmit): string | null {
  const properties = emit.entity['properties'] as Record<string, unknown> | undefined;
  const date = (properties?.['released_at'] as { value?: unknown; } | undefined)?.value;
  return typeof date === 'string' ? date : null;
}

/** Without the « TBA » an announced page holds in place of a title. */
function withoutPlaceholders(translations: EmitTranslations): EmitTranslations {
  const kept = (texts: Readonly<Record<string, string>>): Record<string, string> =>
    Object.fromEntries(Object.entries(texts).filter(([, text]) => !isPlaceholderName(text)));
  const { en, ja, 'ja-latn': latin } = translations;
  return {
    en: kept(en),
    ...(ja === undefined ? {} : { ja: kept(ja) }),
    ...(latin === undefined ? {} : { 'ja-latn': kept(latin) }),
  };
}

/** Out and complete, it is applied alone; announced, it is flagged. */
function judge(emit: MapperEmit, rule: NumberedRule, today: string): Verdict {
  const date = releaseDate(emit);
  if (date === null || date > today) return { level: 'flagged', kind: 'unreleased' };
  if (Object.keys(emit.translations.en).length === 0) {
    return { level: 'proposed', kind: 'new_entity' };
  }
  return { level: 'applied', kind: 'new_entity', rule: rule.rule };
}

async function nextOf(input: SyncInput, rule: NumberedRule): Promise<NewUnit[]> {
  const last = input.corpus.units.latest(rule.entity_type);
  if (last === null) return [];
  const titles = Array.from({ length: LOOK_AHEAD }, (_, i) => `${rule.page} ${last + 1 + i}`);
  const { pages } = await readLatest(input.client, titles);
  const out: NewUnit[] = [];
  for (const title of titles) {
    const page = pages.get(title);
    // Units come in order: past a missing page, there is nothing to add.
    if (page === undefined) break;
    const kind = detectKind(page.wikitext);
    if (kind.kind === 'none' || kind.kind === 'unknown') break;
    const mapped = input.mappers[kind.kind]({ ...page, url: input.client.pageUrl(title) });
    if (mapped === null || mapped.entity.type !== rule.entity_type) break;
    // eslint-disable-next-line no-await-in-loop
    const { html } = await input.client.fetchRendered(title);
    const properties = {
      ...(mapped.entity['properties'] as Record<string, unknown>),
      ...renderedProperties(kind.kind, html),
    };
    // Its links wait: the volume it will join does not exist yet.
    const emit = {
      entity: { ...mapped.entity, properties, relations: [] },
      translations: withoutPlaceholders(mapped.translations),
    };
    const verdict = judge(emit, rule, input.now.slice(0, 10));
    out.push({ page: title, pageId: page.pageId, revision: page.revId, emit, verdict });
  }
  return out;
}

export async function newUnits(input: SyncInput): Promise<readonly NewUnit[]> {
  const out: NewUnit[] = [];
  // eslint-disable-next-line no-await-in-loop
  for (const rule of input.rules.numbered) out.push(...await nextOf(input, rule));
  return out;
}

/** The corpus's units with this run's own. */
export function unitsWith(units: Units, found: readonly NewUnit[]): Units {
  const dates = new Map(found.map((u) => [u.emit.entity.id, releaseDate(u.emit)]));
  return {
    releasedAt: (id) => dates.has(id) ? dates.get(id) : units.releasedAt(id),
    latest: (type) => {
      const last = units.latest(type);
      if (last === null) return null;
      const added = found
        .filter((u) => u.verdict.level === 'applied')
        .map((u) => unitOf(u.emit.entity.id))
        .flatMap((u) => u?.[0] === type ? [u[1]] : []);
      return Math.max(last, ...added);
    },
  };
}
