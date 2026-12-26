/**
 * Applying the decisions registry (ADR-140) to what a machine is about
 * to write. Pure, so the importers, the daily sync and the review
 * queue read a decision the same way: a `reject` is never written
 * again, a `keep` is never lost.
 */
import type { Decision, QueueItem, ValueDecision } from './review.ts';

type Entry = Readonly<Record<string, unknown>>;

/** The parts of an entity file a decision can touch. */
export type DecidableEntity = {
  readonly properties?: Readonly<Record<string, unknown>> | undefined;
  readonly relations?: readonly { readonly type: string; readonly target: string; }[] | undefined;
  readonly [key: string]: unknown;
};

/** JSON with sorted keys, so two equal values compare equal. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${
      Object.keys(record)
        .sort()
        .filter((k) => record[k] !== undefined)
        .map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`)
        .join(',')
    }}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

/** A translated value is decided by its key, any other by its value. */
export function entryValue(entry: Entry): unknown {
  return entry['value_key'] ?? entry['value'];
}

function sinceMatches(entrySince: unknown, decided: string | undefined): boolean {
  if (decided === undefined) return true;
  if (Array.isArray(entrySince)) return entrySince.includes(decided);
  return entrySince === decided;
}

function decisionMatches(decision: ValueDecision, entry: Entry): boolean {
  return canonicalJson(decision.value) === canonicalJson(entryValue(entry))
    && sinceMatches(entry['since'], decision.since);
}

function valueDecisions(
  decisions: readonly Decision[],
  verdict: 'keep' | 'reject',
  property: string,
): ValueDecision[] {
  return decisions.filter((d): d is ValueDecision =>
    'property' in d && d.verdict === verdict && d.property === property
  );
}

/** A stored entry a human chose to keep: no check reports it again. */
export function entryIsKept(
  property: string,
  entry: Entry,
  decisions: readonly Decision[],
): boolean {
  return valueDecisions(decisions, 'keep', property).some((k) => decisionMatches(k, entry));
}

function isEntry(value: unknown): value is Entry {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A bare value is decided as an entry holding only that value. */
function asEntry(value: unknown): Entry {
  return isEntry(value) ? value : { value };
}

/** An entry's value and `since`, a `since` of one source written either
 *  as a string or as a list: what makes two entries the same entry. */
function slot(value: unknown): string {
  const entry = asEntry(value);
  const since = entry['since'];
  const sources = Array.isArray(since) ? [...since].sort() : since === undefined ? [] : [since];
  return `${canonicalJson(entryValue(entry))}@${canonicalJson(sources)}`;
}

/**
 * One property's incoming value under its decisions. A `reject` drops
 * the entries it names. A `keep` drops nothing: in a list, the kept
 * stored entry replaces the incoming entry with its value and `since`,
 * or is put back if the incoming list lost it; a single value kept
 * stays as stored. A list keeps each sibling entry, whatever its
 * `since`: a keep protects one entry, it never decides the others (a
 * contradiction is settled by a keep on one side and a reject on the
 * other). `undefined` means: write nothing for it.
 */
function decideProperty(
  property: string,
  incoming: unknown,
  stored: unknown,
  decisions: readonly Decision[],
): unknown {
  const rejects = valueDecisions(decisions, 'reject', property);
  const keeps = valueDecisions(decisions, 'keep', property);
  if (rejects.length === 0 && keeps.length === 0) return incoming;
  const rejected = (value: unknown): boolean =>
    rejects.some((r) => decisionMatches(r, asEntry(value)));
  const kept = (value: unknown): boolean => keeps.some((k) => decisionMatches(k, asEntry(value)));

  if (!Array.isArray(incoming)) {
    if (stored !== undefined && !Array.isArray(stored) && kept(stored)) return stored;
    return rejected(incoming) ? undefined : incoming;
  }
  let result = incoming.filter((value) => !rejected(value));
  const storedValues = Array.isArray(stored) ? stored : [];
  for (const keptValue of storedValues) {
    if (!kept(keptValue)) continue;
    // The incoming entry with the kept value at the kept `since` is the
    // same entry, perhaps with other qualifiers: the stored one replaces
    // it, so the list never holds the entry twice.
    const same = slot(keptValue);
    const at = result.findIndex((v) => slot(v) === same);
    if (at === -1) result.push(keptValue);
    else {
      result = [...result.slice(0, at), keptValue, ...result.slice(at + 1)]
        .filter((v, i) => i <= at || slot(v) !== same);
    }
  }
  return result.length === 0 ? undefined : result;
}

type Link = { readonly type: string; readonly target: string; };

function linkDecided(d: Decision, verdict: 'keep' | 'reject', link: Link): boolean {
  return 'relation' in d && d.verdict === verdict && d.relation === link.type
    && d.target === link.target;
}

/**
 * `incoming` as a machine may write it, given the entity's `stored` file
 * and its decisions. Properties the incoming file does not carry are
 * left to the caller's merge, which keeps them.
 */
export function applyDecisions<T extends DecidableEntity>(
  incoming: T,
  stored: DecidableEntity | undefined,
  decisions: readonly Decision[],
): T {
  if (decisions.length === 0) return incoming;
  const properties: Record<string, unknown> = {};
  for (const [property, value] of Object.entries(incoming.properties ?? {})) {
    const decided = decideProperty(property, value, stored?.properties?.[property], decisions);
    if (decided !== undefined) properties[property] = decided;
  }
  const relations = (incoming.relations ?? []).filter((r) =>
    !decisions.some((d) => linkDecided(d, 'reject', r))
  );
  for (const link of stored?.relations ?? []) {
    if (!decisions.some((d) => linkDecided(d, 'keep', link))) continue;
    if (!relations.some((r) => r.type === link.type && r.target === link.target)) {
      relations.push(link);
    }
  }
  return {
    ...incoming,
    ...(incoming.properties === undefined ? {} : { properties }),
    ...(incoming.relations === undefined ? {} : { relations }),
  };
}

/**
 * A queue item a decision already answered: it never re-enters. A value
 * is answered when its proposal was rejected, or when the value the item
 * is about (the proposal, else the current value) was kept. A link is
 * answered by any decision on it. A merge is answered by a `distinct`
 * on either side: pass both entities' decisions, and `entity`, the id
 * the item's file is about.
 */
export function itemIsSettled(
  item: QueueItem,
  decisions: readonly Decision[],
  entity?: string,
): boolean {
  const subject = item.subject;
  if ('property' in subject) {
    const about = (d: Decision, verdict: 'keep' | 'reject'): d is ValueDecision =>
      'property' in d && d.verdict === verdict && d.property === subject.property
      && (d.since === undefined || d.since === item.since);
    const same = (d: ValueDecision, value: unknown): boolean =>
      canonicalJson(d.value) === canonicalJson(value);
    const proposed = item.proposed;
    if (proposed !== undefined && decisions.some((d) => about(d, 'reject') && same(d, proposed))) {
      return true;
    }
    const value = proposed ?? item.current;
    return value !== undefined && decisions.some((d) => about(d, 'keep') && same(d, value));
  }
  if ('relation' in subject) {
    return decisions.some((d) =>
      'relation' in d && d.relation === subject.relation && d.target === subject.target
    );
  }
  return item.kind === 'merge'
    && decisions.some((d) =>
      'other' in d && (d.other === item.proposed || (entity !== undefined && d.other === entity))
    );
}
