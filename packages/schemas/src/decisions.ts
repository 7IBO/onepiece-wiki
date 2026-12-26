/**
 * Applying the decisions registry (ADR-140) to what a machine is about
 * to write. Pure, so the importers, the daily sync and the review
 * queue read a decision the same way: a `reject` is never written
 * again, a `keep` is never replaced.
 */
import type { Decision, QueueItem, RelationDecision, ValueDecision } from './review.ts';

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

/** One property's incoming value, with rejected entries dropped and kept
 *  stored entries restored. `undefined` means: write nothing for it. */
function decideProperty(
  property: string,
  incoming: unknown,
  stored: unknown,
  decisions: readonly Decision[],
): unknown {
  const rejects = valueDecisions(decisions, 'reject', property);
  const keeps = valueDecisions(decisions, 'keep', property);
  if (rejects.length === 0 && keeps.length === 0) return incoming;

  const single = !Array.isArray(incoming);
  const incomingEntries = (single ? [incoming] : incoming as unknown[]).filter(isEntry);
  const storedEntries = (Array.isArray(stored) ? stored : [stored]).filter(isEntry);

  const keptStored = storedEntries.filter((entry) => keeps.some((k) => decisionMatches(k, entry)));
  const keptSince = new Set(keptStored.map((entry) => canonicalJson(entry['since'])));

  const result = incomingEntries.filter((entry) => {
    if (rejects.some((r) => decisionMatches(r, entry))) return false;
    const replacesKept = keptSince.has(canonicalJson(entry['since']))
      && !keptStored.some((kept) => canonicalJson(kept) === canonicalJson(entry));
    return !replacesKept;
  });
  for (const kept of keptStored) {
    if (!result.some((entry) => canonicalJson(entry) === canonicalJson(kept))) result.push(kept);
  }

  if (result.length === 0) return undefined;
  return single ? result[0] : result;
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
  const rejectedLinks = decisions.filter((d): d is RelationDecision => 'relation' in d);
  const relations = (incoming.relations ?? []).filter((r) =>
    !rejectedLinks.some((d) => d.relation === r.type && d.target === r.target)
  );
  return {
    ...incoming,
    ...(incoming.properties === undefined ? {} : { properties }),
    ...(incoming.relations === undefined ? {} : { relations }),
  };
}

/** A queue item a decision already answered: it never re-enters. */
export function itemIsSettled(item: QueueItem, decisions: readonly Decision[]): boolean {
  const subject = item.subject;
  if ('property' in subject) {
    if (item.proposed === undefined) return false;
    const proposed = canonicalJson(item.proposed);
    return decisions.some((d) =>
      'property' in d && d.verdict === 'reject' && d.property === subject.property
      && canonicalJson(d.value) === proposed
      && (d.since === undefined || d.since === item.since)
    );
  }
  if ('relation' in subject) {
    return decisions.some((d) =>
      'relation' in d && d.relation === subject.relation && d.target === subject.target
    );
  }
  return item.kind === 'merge'
    && decisions.some((d) => 'other' in d && d.other === item.proposed);
}
