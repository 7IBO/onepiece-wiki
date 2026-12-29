/**
 * One reading of Fandom, turned into a plan: for each page we follow that
 * moved in the period, every change since its import, each at its level, and the chapters and
 * episodes that came out. It writes nothing: the plan is what a later
 * step applies, and what a dry run shows.
 */
import {
  type DecidableEntity,
  type Decision,
  itemIsSettled,
  QueueItem,
} from '@onepiece-wiki/schemas';
import type { EmitTranslations, MapperEmit } from '../emit.ts';
import type { FandomClient } from '../fandom/client.ts';
import { detectKind, type Mapper, type MapperKind } from '../fandom/crawl.ts';
import {
  type PageRevision,
  readAt,
  readLatest,
  readRevisions,
  type RecentChange,
  recentChanges,
} from '../fandom/history.ts';
import type { FandomPageLink, FandomRegistry } from '../fandom/registry.ts';
import { joinTabsTop, tabsTopArticle, tabsTopTemplate } from '../fandom/tabs-top.ts';
import { classify, type Level, type Units, type Verdict } from './classify.ts';
import {
  compareFacts,
  type FactChange,
  type FactGroups,
  factsOf,
  type SourceLocale,
  type Texts,
} from './facts.ts';
import { newUnits, unitsWith } from './new-units.ts';
import type { SyncRules } from './rules.ts';

export type SyncChange = {
  readonly entity: string;
  readonly page: string;
  readonly level: Level;
  readonly rule?: string;
  /** The change as the review queue keeps it, whatever its level. */
  readonly item: QueueItem;
  /** What the page stopped showing as this value came. */
  readonly left?: readonly unknown[];
  /** The language of a text that changed under the same value. */
  readonly locale?: SourceLocale;
  /** The words behind a translation key, which the queue does not keep. */
  readonly texts?: { readonly current?: Texts; readonly proposed?: Texts; };
  /** The source our own value is dated at. */
  readonly held_at?: string;
  /** A new chapter or episode, ready to write. */
  readonly emit?: MapperEmit;
};

/** A page the run could not judge. Said, never taken as « no change ». */
export type SyncProblem = {
  readonly entity: string;
  readonly page: string;
  readonly why:
    | 'page_gone'
    | 'other_page'
    | 'revision_unreadable'
    | 'infobox_gone'
    | 'entity_unknown'
    | 'item_invalid';
};

export type SyncPlan = {
  readonly since: string;
  readonly read_at: string;
  readonly counts: {
    readonly recent_changes: number;
    readonly pages_followed: number;
    readonly pages_without_infobox: number;
    readonly already_settled: number;
  };
  readonly changes: readonly SyncChange[];
  readonly problems: readonly SyncProblem[];
  /** What a mapper could not read in the new text of a page. */
  readonly unread: readonly { readonly entity: string; readonly note: string; }[];
};

/** The corpus as the plan reads it, so tests need no files. */
export type SyncCorpus = {
  readonly entity: (id: string) => DecidableEntity | undefined;
  readonly texts: (id: string) => Promise<(key: string) => Texts>;
  readonly decisions: (id: string) => readonly Decision[];
  readonly units: Units;
};

export type SyncInput = {
  readonly client: FandomClient;
  readonly registry: FandomRegistry;
  readonly corpus: SyncCorpus;
  readonly mappers: Readonly<Record<MapperKind, Mapper>>;
  readonly rules: SyncRules;
  /** The review source every page read here belongs to. */
  readonly source: string;
  readonly since: string;
  readonly now: string;
  readonly log?: (line: string) => void;
};

type Touched = { readonly link: FandomPageLink; readonly base: number | 'none' | 'at_start'; };

/** The followed pages the feed names, by page id so a rename is seen,
 *  with the revision to compare from: the imported one, else the one
 *  before the period's first edit. With neither (only its template or a
 *  log moved), the page is read as it was when the period started. */
export function touchedPages(
  registry: FandomRegistry,
  feed: readonly RecentChange[],
): readonly Touched[] {
  const byId = new Map<number, RecentChange[]>();
  const byTitle = new Map<string, RecentChange[]>();
  for (const change of feed) {
    const title = tabsTopArticle(change.title) ?? change.title;
    byTitle.set(title, [...byTitle.get(title) ?? [], change]);
    if (change.pageId !== 0) {
      byId.set(change.pageId, [...byId.get(change.pageId) ?? [], change]);
    }
  }
  return registry.pages.flatMap((link) => {
    const changes = [...byTitle.get(link.page) ?? [], ...byId.get(link.pageId) ?? []];
    if (changes.length === 0) return [];
    const own = changes.filter((c) => tabsTopArticle(c.title) === null)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const first = own.find((c) => c.created || c.oldRevId !== 0);
    const base = link.lastRevId ?? (first?.created === true ? 'none' : first?.oldRevId);
    return [{ link, base: base ?? 'at_start' }];
  });
}

/** `character.<their slug>.name.x` under the entity's own slug: a page's
 *  name can give another slug than the id we settled on. */
function underOurSlug(value: unknown, theirs: string, ours: string): unknown {
  const [type, slug] = theirs.split(':');
  const prefix = `${type}.${slug}.`;
  if (typeof value !== 'string' || !value.startsWith(prefix)) return value;
  return `${type}.${ours.split(':')[1]}.${value.slice(prefix.length)}`;
}

function textsIn(translations: EmitTranslations, key: string): Texts {
  const { en, ja, 'ja-latn': latin } = translations;
  return {
    ...(en[key] === undefined ? {} : { en: en[key] }),
    ...(ja?.[key] === undefined ? {} : { ja: ja[key] }),
    ...(latin?.[key] === undefined ? {} : { 'ja-latn': latin[key] }),
  };
}

function mappedFacts(mapped: MapperEmit | null, entity: string): FactGroups {
  if (mapped === null) return new Map();
  const groups = factsOf(mapped.entity, (key) => textsIn(mapped.translations, key));
  return new Map([...groups].map(([group, facts]) => [
    group,
    facts.map((fact) => ({ ...fact, value: underOurSlug(fact.value, mapped.entity.id, entity) })),
  ]));
}

type Judge = {
  readonly input: SyncInput;
  readonly changes: SyncChange[];
  readonly problems: SyncProblem[];
  settled: number;
};

/** Keeps a change unless a human already answered it. */
function keep(
  judge: Judge,
  change: Omit<SyncChange, 'item' | 'level' | 'rule'> & { readonly revision: number; },
  verdict: Verdict,
  item: { subject: unknown; current?: unknown; proposed?: unknown; since?: string; },
): void {
  const { input } = judge;
  const { revision, ...rest } = change;
  const says = 'entity' in (item.subject as object) ? undefined : item.proposed;
  const parsed = QueueItem.safeParse({
    ...item,
    // The queue has two levels; an applied change is a proposal the rule
    // accepted, and keeps the shape a human can reject later.
    level: verdict.level === 'flagged' ? 'flagged' : 'proposed',
    kind: verdict.kind,
    evidence: [{
      source: input.source,
      url: input.client.pageUrl(change.page),
      revision,
      ...(says === undefined ? {} : { says }),
      read_at: input.now,
    }],
    created_at: input.now,
  });
  if (!parsed.success) {
    judge.problems.push({ entity: change.entity, page: change.page, why: 'item_invalid' });
    return;
  }
  if (itemIsSettled(parsed.data, input.corpus.decisions(change.entity), change.entity)) {
    judge.settled += 1;
    return;
  }
  judge.changes.push({
    ...rest,
    level: verdict.level,
    ...(verdict.rule === undefined ? {} : { rule: verdict.rule }),
    item: parsed.data,
  });
}

function keepFact(
  judge: Judge,
  at: { entity: string; page: string; revision: number; },
  change: FactChange,
  verdict: Verdict,
): void {
  const { before, after } = change;
  const heldAt = before?.anchors[0];
  // A withdrawn value is told from its siblings by its own source.
  const since = after === undefined ? heldAt : after.anchors[0];
  const current = before?.texts;
  const proposed = after?.texts;
  keep(
    judge,
    {
      ...at,
      ...(change.locale === undefined ? {} : { locale: change.locale }),
      ...(heldAt === undefined ? {} : { held_at: heldAt }),
      ...(change.left === undefined ? {} : { left: change.left.map((f) => f.value) }),
      ...(current === undefined && proposed === undefined ? {} : {
        texts: {
          ...(current === undefined ? {} : { current }),
          ...(proposed === undefined ? {} : { proposed }),
        },
      }),
    },
    verdict,
    {
      subject: change.subject,
      ...(before === undefined ? {} : { current: before.value }),
      ...(after === undefined ? {} : { proposed: after.value }),
      ...(since === undefined ? {} : { since }),
    },
  );
}

type Reading = { readonly live: PageRevision; readonly base: PageRevision | null; };

/** Both texts with their infobox: a main character's is in a template
 *  that has its own history, read as it was on the day of the import.
 *  A side is null when the article calls a template that cannot be read. */
async function withInfobox(
  input: SyncInput,
  link: FandomPageLink,
  read: Reading,
): Promise<{ readonly live: PageRevision | null; readonly base: PageRevision | null; }> {
  // Each side names its own: a box can move into a template, or out of it.
  const joined = async (page: PageRevision, iso: string): Promise<PageRevision | null> => {
    const template = tabsTopTemplate(page.wikitext);
    if (template === null) return page;
    const box = await readAt(input.client, template, iso);
    return box === null ? null : { ...page, wikitext: joinTabsTop(box.wikitext, page.wikitext) };
  };
  return {
    live: await joined(read.live, input.now),
    base: read.base === null
      ? null
      : await joined(read.base, link.lastImportedAt ?? input.since),
  };
}

export async function planSync(input: SyncInput): Promise<SyncPlan> {
  const { client, corpus, mappers } = input;
  const log = input.log ?? ((): void => {});
  const judge: Judge = { input, changes: [], problems: [], settled: 0 };
  const unread: { entity: string; note: string; }[] = [];
  let withoutInfobox = 0;

  const feed = await recentChanges(client, input.since);
  const touched = touchedPages(input.registry, feed);
  log(`${feed.length} change(s) since ${input.since}, ${touched.length} on pages we follow`);

  // New units first: a fact citing one is then placed by its date.
  const units = await newUnits(input);
  const ctx = {
    rules: input.rules,
    today: input.now.slice(0, 10),
    units: unitsWith(corpus.units, units),
  };
  for (const unit of units) {
    keep(
      judge,
      { entity: unit.emit.entity.id, page: unit.page, revision: unit.revision, emit: unit.emit },
      unit.verdict,
      { subject: { entity: true } },
    );
  }

  const latest = await readLatest(client, touched.map((t) => t.link.page));
  const moved = touched.flatMap(({ link, base }) => {
    const problem = (why: SyncProblem['why']): [] => {
      judge.problems.push({ entity: link.entityId, page: link.page, why });
      return [];
    };
    const target = latest.redirects.get(link.page);
    const live = latest.pages.get(target ?? link.page);
    if (live === undefined) {
      return problem(latest.missing.has(target ?? link.page) ? 'page_gone' : 'revision_unreadable');
    }
    // Another page's text would read as a rewrite of this entity: ours
    // was merged into it, or moved away and its title taken.
    if (link.pageId !== 0 && live.pageId !== link.pageId) return problem('other_page');
    if (target !== undefined) {
      keep(
        judge,
        { entity: link.entityId, page: target, revision: live.revId },
        { level: 'flagged', kind: 'rename' },
        { subject: { entity: true }, current: link.page, proposed: target },
      );
    }
    return [{ link, base, live }];
  });
  const bases = await readRevisions(
    client,
    moved.flatMap((m) => typeof m.base === 'number' ? [m.base] : []),
  );

  for (const { link, base, live } of moved) {
    const entity = link.entityId;
    const at = { entity, page: live.title };
    const stored = corpus.entity(entity);
    const was = typeof base === 'number'
      ? bases.get(base) ?? null
      // eslint-disable-next-line no-await-in-loop
      : base === 'none'
      ? null
      : await readAt(client, live.title, input.since);
    if (stored === undefined || (was === null && base !== 'none')) {
      judge.problems.push({
        ...at,
        why: stored === undefined ? 'entity_unknown' : 'revision_unreadable',
      });
      continue;
    }
    // eslint-disable-next-line no-await-in-loop
    const read = await withInfobox(input, link, { live, base: was });
    if (read.live === null || (read.base === null && was !== null)) {
      judge.problems.push({
        ...at,
        why: read.live === null ? 'infobox_gone' : 'revision_unreadable',
      });
      continue;
    }
    const map = (page: PageRevision): ReturnType<Mapper> => {
      const kind = detectKind(page.wikitext);
      if (kind.kind === 'none' || kind.kind === 'unknown') return null;
      return mappers[kind.kind]({ ...page, url: client.pageUrl(page.title) });
    };
    const after = map(read.live);
    const before = read.base === null ? null : map(read.base);
    if (after === null) {
      if (before === null) withoutInfobox += 1;
      else judge.problems.push({ ...at, why: 'infobox_gone' });
      continue;
    }
    // With no box to compare from, all of the page would pass for new.
    if (before === null && base !== 'none') {
      judge.problems.push({ ...at, why: 'revision_unreadable' });
      continue;
    }
    for (const note of after.warnings) {
      if (before?.warnings.includes(note) !== true) unread.push({ entity, note });
    }
    // eslint-disable-next-line no-await-in-loop
    const held = factsOf(stored, await corpus.texts(entity));
    for (
      const change of compareFacts(mappedFacts(before, entity), mappedFacts(after, entity), held)
    ) {
      const verdict = classify(entity.split(':')[0] ?? '', change, held, ctx);
      keepFact(
        judge,
        { ...at, revision: live.revId },
        change,
        // A page created since has no earlier text to prove an edit.
        verdict.level === 'applied' && before === null
          ? { level: 'proposed', kind: verdict.kind }
          : verdict,
      );
    }
  }

  return {
    since: input.since,
    read_at: input.now,
    counts: {
      recent_changes: feed.length,
      pages_followed: touched.length,
      pages_without_infobox: withoutInfobox,
      already_settled: judge.settled,
    },
    changes: judge.changes,
    problems: judge.problems,
    unread,
  };
}
