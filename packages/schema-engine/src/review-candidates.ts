/**
 * What the corpus itself puts in the review queue (ADR-140): possible
 * duplicates, names with a parenthesised part (ADR-124) and values dated
 * before the entity's first appearance. None of them blocks CI: on
 * 2026-12-26 the corpus held 66 such names and 19 such values, most of
 * them right, because appearances cover only part of the corpus. The
 * daily sync turns these into queue items; a decision silences one.
 */
import {
  type Decision,
  type DecisionFile,
  entryIsKept,
  type QueueKind,
} from '@onepiece-wiki/schemas';
import type { LoadedEntity } from './entity-loader.ts';
import type { ValidatedCatalogue } from './meta-validator.ts';

/** The queue's subject shape, with plain ids: a candidate is read from
 *  the corpus, which `check:references` already resolved. */
export type CandidateSubject =
  | { readonly property: string; }
  | { readonly relation: string; readonly target: string; }
  | { readonly entity: true; };

export type ReviewCandidate = {
  readonly entity: string;
  readonly kind: Extract<QueueKind, 'merge' | 'name' | 'before_first_appearance'>;
  readonly subject: CandidateSubject;
  readonly message: string;
  readonly proposed?: string;
  readonly since?: string;
};

type Entry = Readonly<Record<string, unknown>>;

function entriesOf(value: unknown): readonly Entry[] {
  const list = Array.isArray(value) ? value : [value];
  return list.filter((e): e is Entry => e !== null && typeof e === 'object' && !Array.isArray(e));
}

function decisionsOf(
  decisions: ReadonlyMap<string, DecisionFile>,
  entity: string,
): readonly Decision[] {
  return decisions.get(entity)?.decisions ?? [];
}

/** Accents, case and punctuation do not tell two names apart. */
export function normalizeName(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(
    /[^\p{L}\p{N}]+/gu,
    '',
  );
}

function duplicates(
  entities: ReadonlyMap<string, LoadedEntity>,
  text: (key: string) => string | undefined,
  decisions: ReadonlyMap<string, DecisionFile>,
): ReviewCandidate[] {
  const groups = new Map<string, string[]>();
  for (const entity of entities.values()) {
    const key = entity.data['canonical_name_key'];
    const name = typeof key === 'string' ? text(key) : undefined;
    if (name === undefined || normalizeName(name) === '') continue;
    const group = `${entity.type}\u0000${normalizeName(name)}`;
    groups.set(group, [...groups.get(group) ?? [], entity.id]);
  }
  const out: ReviewCandidate[] = [];
  for (const ids of groups.values()) {
    const sorted = [...ids].sort();
    for (const [i, a] of sorted.entries()) {
      for (const b of sorted.slice(i + 1)) {
        const apart = [...decisionsOf(decisions, a), ...decisionsOf(decisions, b)]
          .some((d) => 'other' in d && (d.other === a || d.other === b));
        if (apart) continue;
        out.push({
          entity: a,
          kind: 'merge',
          subject: { entity: true },
          proposed: b,
          message: `same name as ${b}`,
        });
      }
    }
  }
  return out;
}

function parenthesisedNames(
  entities: ReadonlyMap<string, LoadedEntity>,
  catalogue: ValidatedCatalogue,
  text: (key: string) => string | undefined,
  decisions: ReadonlyMap<string, DecisionFile>,
): ReviewCandidate[] {
  const nameLike: readonly string[] = [...catalogue.propertyTypes.values()]
    .filter((p) => p.romanizable === true && p.value_type === 'i18n_key')
    .map((p) => p.id);
  const out: ReviewCandidate[] = [];
  for (const entity of entities.values()) {
    const properties = (entity.data['properties'] ?? {}) as Record<string, unknown>;
    for (const property of nameLike) {
      for (const entry of entriesOf(properties[property])) {
        const key = entry['value_key'];
        const name = typeof key === 'string' ? text(key) : undefined;
        if (name === undefined || !/\([^)]*\)/.test(name)) continue;
        if (entryIsKept(property, entry, decisionsOf(decisions, entity.id))) continue;
        out.push({
          entity: entity.id,
          kind: 'name',
          subject: { property },
          message: `"${name}" carries a parenthesis (ADR-124)`,
        });
      }
    }
  }
  return out;
}

/** `type:123` → [type, 123]; a unit is ordered by its numeric slug. */
function unitOf(ref: unknown): readonly [string, number] | undefined {
  const first = Array.isArray(ref) ? ref[0] : ref;
  if (typeof first !== 'string') return undefined;
  const match = /^([a-z0-9-]+):(\d+)$/.exec(first);
  return match?.[1] === undefined ? undefined : [match[1], Number(match[2])];
}

/** Earliest unit, per unit type, of each entity a `marks_appearance`
 *  relation points at. */
export function firstAppearances(
  entities: ReadonlyMap<string, LoadedEntity>,
  catalogue: ValidatedCatalogue,
): ReadonlyMap<string, ReadonlyMap<string, number>> {
  const marking = new Set<string>(
    [...catalogue.relationTypes.values()].filter((r) => r.marks_appearance).map((r) => r.id),
  );
  const first = new Map<string, Map<string, number>>();
  for (const entity of entities.values()) {
    const unit = unitOf(entity.id);
    if (unit === undefined) continue;
    const relations = (entity.data['relations'] ?? []) as readonly {
      type: string;
      target: string;
    }[];
    for (const relation of relations) {
      if (!marking.has(relation.type)) continue;
      const seen = first.get(relation.target) ?? new Map<string, number>();
      seen.set(unit[0], Math.min(seen.get(unit[0]) ?? unit[1], unit[1]));
      first.set(relation.target, seen);
    }
  }
  return first;
}

function beforeFirstAppearance(
  entities: ReadonlyMap<string, LoadedEntity>,
  catalogue: ValidatedCatalogue,
  decisions: ReadonlyMap<string, DecisionFile>,
): ReviewCandidate[] {
  const first = firstAppearances(entities, catalogue);
  const out: ReviewCandidate[] = [];
  /** The unit a value is dated at, when it comes before the first one. */
  const early = (entity: string, since: unknown): { since: string; why: string; } | undefined => {
    const unit = unitOf(since);
    const seen = unit === undefined ? undefined : first.get(entity)?.get(unit[0]);
    if (unit === undefined || seen === undefined || unit[1] >= seen) return undefined;
    const at = `${unit[0]}:${unit[1]}`;
    return { since: at, why: `${at}, before its first appearance at ${unit[0]}:${seen}` };
  };
  for (const entity of entities.values()) {
    const properties = (entity.data['properties'] ?? {}) as Record<string, unknown>;
    for (const [property, value] of Object.entries(properties)) {
      for (const entry of entriesOf(value)) {
        const found = early(entity.id, entry['since']);
        if (found === undefined) continue;
        if (entryIsKept(property, entry, decisionsOf(decisions, entity.id))) continue;
        out.push({
          entity: entity.id,
          kind: 'before_first_appearance',
          subject: { property },
          since: found.since,
          message: `${property} dated ${found.why}`,
        });
      }
    }
    const relations = (entity.data['relations'] ?? []) as readonly {
      type: string;
      target: string;
      qualifiers?: Record<string, unknown>;
    }[];
    for (const relation of relations) {
      const found = early(entity.id, relation.qualifiers?.['since']);
      if (found === undefined) continue;
      const decided = decisionsOf(decisions, entity.id).some((d) =>
        'relation' in d && d.relation === relation.type && d.target === relation.target
      );
      if (decided) continue;
      out.push({
        entity: entity.id,
        kind: 'before_first_appearance',
        subject: { relation: relation.type, target: relation.target },
        since: found.since,
        message: `${relation.type} → ${relation.target} dated ${found.why}`,
      });
    }
  }
  return out;
}

/** Every candidate, ordered by entity, for the sync and for the CI log. */
export function findReviewCandidates(
  entities: ReadonlyMap<string, LoadedEntity>,
  catalogue: ValidatedCatalogue,
  text: (key: string) => string | undefined,
  decisions: ReadonlyMap<string, DecisionFile>,
): readonly ReviewCandidate[] {
  return [
    ...duplicates(entities, text, decisions),
    ...parenthesisedNames(entities, catalogue, text, decisions),
    ...beforeFirstAppearance(entities, catalogue, decisions),
  ].sort((a, b) => a.entity.localeCompare(b.entity));
}
