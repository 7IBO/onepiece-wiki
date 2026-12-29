/**
 * A plan turned into file contents: what is applied alone goes into the
 * entities, the rest into the review queue, and the ledger moves on for
 * the pages that have nothing left to answer. A page whose changes wait
 * keeps its revision, so each run reads it again until a human answers.
 */
import {
  canonicalJson,
  type DecidableEntity,
  EntityId,
  type QueueFile,
  type QueueItem,
  subjectKey,
  upsertQueueItem,
} from '@onepiece-wiki/schemas';
import { buildEmitFiles } from '../emit.ts';
import type { FandomRegistry, ImportedPage } from '../fandom/registry.ts';
import { recordImports } from '../fandom/registry.ts';
import type { SyncChange, SyncPlan } from './plan.ts';

export type ApplyState = {
  readonly universe: string;
  readonly registry: FandomRegistry;
  /** The entity's file as it is written: a parsed one lost some fields. */
  readonly entity: (id: string) => DecidableEntity | undefined;
  readonly queue: (id: string) => QueueFile | undefined;
  /** Why `check:review` would refuse this item, or null. */
  readonly refusal: (entity: string, item: QueueItem) => string | null;
};

export type SyncWrites = {
  /** Path from the repository's root to its content; null deletes it. */
  readonly files: ReadonlyMap<string, string | null>;
  readonly registry: FandomRegistry;
  readonly queued: number;
  readonly applied: number;
  /** Changes no file could take this time; their pages are read again. */
  readonly held: readonly { readonly entity: string; readonly why: string; }[];
};

/** Past this share of the pages we follow, a run writes nothing: a
 *  mapper that broke or a mass edit, not a day of corrections. */
const MAX_SHARE = 0.05;

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function pathOf(universe: string, folder: string, id: string): string {
  return `data/universes/${universe}/${folder}/${id.replace(':', '/')}.json`;
}

/** What an item asks, without when it was read: an edit elsewhere on the
 *  page must not rewrite an item that already waits. */
function asks(item: QueueItem): string {
  const { created_at: _created, evidence: _evidence, ...rest } = item;
  return canonicalJson(rest);
}

/** Kinds another tool or a person queues, never this one. */
const NOT_OURS: ReadonlySet<QueueItem['kind']> = new Set(['merge', 'appearance_type', 'name']);

function isOurs(item: QueueItem, source: string): boolean {
  return !NOT_OURS.has(item.kind) && item.evidence.length > 0
    && item.evidence.every((e) => e.source === source);
}

/** Why nothing of this plan may be written, or null. What already waits
 *  does not count, or a long queue would stop every run; a page that
 *  lost its infobox does, since a broken detector reads them all so. */
export function tooMuch(
  plan: SyncPlan,
  followed: number,
  queue: ApplyState['queue'],
): string | null {
  const waits = ({ entity, item }: SyncChange): boolean =>
    queue(entity)?.items.some((i) => asks(i) === asks(item)) ?? false;
  const fresh = plan.changes.filter((c) => !waits(c));
  const moved = new Set([...fresh, ...plan.problems].map((c) => c.entity)).size
    + plan.counts.pages_without_infobox;
  if (moved <= followed * MAX_SHARE) return null;
  return `${moved} of the ${followed} pages we follow would change or could not be judged, `
    + `more than ${MAX_SHARE * 100} %. Nothing was written.`;
}

/** The page's items as the queue keeps them, one per subject: a flagged
 *  one first, then one that proposes a value. */
function oneBySubject(
  changes: readonly SyncChange[],
): { readonly kept: QueueItem[]; readonly waiting: number; } {
  const rank = ({ item }: SyncChange): number =>
    (item.level === 'flagged' ? 0 : 2) + (item.proposed === undefined ? 1 : 0);
  const kept = new Map<string, QueueItem>();
  let waiting = 0;
  for (const { item } of [...changes].sort((a, b) => rank(a) - rank(b))) {
    const key = subjectKey(item.subject);
    const first = kept.get(key);
    if (first === undefined) kept.set(key, item);
    // One title corrected in two languages is one item, with both texts.
    else if (asks(first) !== asks(item)) waiting += 1;
  }
  return { kept: [...kept.values()], waiting };
}

/** The entity with each entry added at the end of its list. */
function withEntries(entity: DecidableEntity, changes: readonly SyncChange[]): DecidableEntity {
  const properties = { ...entity.properties };
  for (const { item, entry } of changes) {
    if (!('property' in item.subject)) continue;
    const stored = properties[item.subject.property];
    properties[item.subject.property] = [...Array.isArray(stored) ? stored : [], entry];
  }
  return { ...entity, properties };
}

export function applyPlan(plan: SyncPlan, state: ApplyState, source: string): SyncWrites {
  const files = new Map<string, string | null>();
  const held: { entity: string; why: string; }[] = [];
  const imports: ImportedPage[] = [];
  const failed = new Set(plan.problems.map((p) => p.entity));
  let applied = 0;
  let queued = 0;

  const byEntity = new Map<string, SyncChange[]>();
  for (const change of plan.changes) {
    const { emit } = change;
    if (emit === undefined) {
      byEntity.set(change.entity, [...byEntity.get(change.entity) ?? [], change]);
      continue;
    }
    // One still to come has no entity to hang a queue file on, and is
    // looked for again at each run.
    if (change.level !== 'applied') continue;
    for (const file of buildEmitFiles(emit, state.universe)) files.set(file.path, file.content);
    applied += 1;
    imports.push({
      entityId: change.entity,
      page: change.page,
      pageId: change.pageId ?? 0,
      ...(change.item.evidence[0]?.revision === undefined
        ? {}
        : { revId: change.item.evidence[0].revision }),
      importedAt: plan.read_at,
    });
  }

  for (const page of plan.judged) {
    const { entity } = page;
    const changes = byEntity.get(entity) ?? [];
    const alone = changes.filter((c) => c.level === 'applied');
    const stored = state.entity(entity);
    if (alone.length > 0 && stored !== undefined) {
      files.set(pathOf(state.universe, 'entities', entity), json(withEntries(stored, alone)));
      applied += alone.length;
    }

    const { kept, waiting } = oneBySubject(changes.filter((c) => c.level !== 'applied'));
    if (waiting > 0) {
      held.push({ entity, why: `${waiting} more change(s) on a subject that waits` });
    }
    const before = state.queue(entity);
    const others = before?.items.filter((i) => !isOurs(i, source)) ?? [];
    const ours = kept.flatMap((item) => {
      const why = others.some((o) => subjectKey(o.subject) === subjectKey(item.subject))
        ? 'another source waits on the same subject'
        : state.refusal(entity, item);
      if (why !== null) {
        held.push({ entity, why });
        return [];
      }
      return [before?.items.find((i) => asks(i) === asks(item)) ?? item];
    });
    queued += ours.length;

    // Rebuilt from this reading: what the page took back no longer waits.
    const after = [...others, ...ours].reduce<QueueFile | undefined>(
      (file, item) => upsertQueueItem(file, EntityId.parse(entity), item),
      undefined,
    );
    const path = pathOf(state.universe, 'review-queue', entity);
    if (after === undefined && before !== undefined) files.set(path, null);
    if (after !== undefined && canonicalJson(after.items) !== canonicalJson(before?.items)) {
      files.set(path, json(after));
    }

    if (kept.length > 0 || failed.has(entity)) continue;
    imports.push({
      entityId: entity,
      page: page.page,
      pageId: page.pageId,
      revId: page.revision,
      importedAt: plan.read_at,
    });
  }
  return { files, registry: recordImports(state.registry, imports), queued, applied, held };
}
