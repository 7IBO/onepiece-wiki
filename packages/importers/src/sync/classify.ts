/**
 * Which of the three levels a change goes to: applied alone, proposed,
 * or flagged. Flagged is judged first, so a fact that touches a recent
 * spoiler never passes for a simple one. What is applied alone only
 * adds: it never replaces, removes or moves a first appearance.
 */
import type { QueueKind } from '@onepiece-wiki/schemas';
import type { Fact, FactChange, FactGroups } from './facts.ts';
import type { SyncRules } from './rules.ts';

export type Level = 'applied' | 'proposed' | 'flagged';
export type Verdict = {
  readonly level: Level;
  readonly kind: QueueKind;
  /** The rule that let it through alone (`sync-rules.json`). */
  readonly rule?: string;
};

/** What the corpus knows of the units (chapters, episodes) facts cite. */
export type Units = {
  /** The unit's own date; null when it has none, undefined when absent. */
  readonly releasedAt: (id: string) => string | null | undefined;
  /** The highest number held of a type the story is told in, else null. */
  readonly latest: (type: string) => number | null;
};

export type ClassifyContext = {
  readonly rules: SyncRules;
  readonly units: Units;
  /** Today, `YYYY-MM-DD`. */
  readonly today: string;
};

const DAY = 86_400_000;

/** `type:123` as [type, 123], or null for a source with no number. */
export function unitOf(id: string): readonly [string, number] | null {
  const match = /^([a-z0-9-]+):(\d+)$/.exec(id);
  return match?.[1] === undefined ? null : [match[1], Number(match[2])];
}

type Age = 'unreleased' | 'recent' | 'published' | 'unknown';

/**
 * How old a cited source is. A numbered unit with no date is placed by
 * its rank: units come out weekly, so the last ones within the recent
 * period are recent. A source that says nothing of its date (a databook
 * card, an SBS) stays unknown, and unknown is never applied alone.
 */
export function ageOf(id: string, ctx: ClassifyContext): Age {
  const date = ctx.units.releasedAt(id);
  if (typeof date === 'string') {
    if (date > ctx.today) return 'unreleased';
    const days = (Date.parse(ctx.today) - Date.parse(date)) / DAY;
    return days < ctx.rules.recent_days ? 'recent' : 'published';
  }
  const unit = unitOf(id);
  const latest = unit === null ? null : ctx.units.latest(unit[0]);
  if (unit === null || latest === null) return 'unknown';
  if (unit[1] > latest) return 'unreleased';
  if (date === undefined) return 'unknown';
  return unit[1] > latest - Math.ceil(ctx.rules.recent_days / 7) ? 'recent' : 'published';
}

/** The earliest unit of `type` any stored fact is dated at. */
function firstHeld(stored: FactGroups, type: string): number | null {
  let first: number | null = null;
  for (const fact of [...stored.values()].flat()) {
    for (const anchor of fact.anchors) {
      const unit = unitOf(anchor);
      if (unit?.[0] === type && (first === null || unit[1] < first)) first = unit[1];
    }
  }
  return first;
}

function comesBeforeFirst(after: Fact, stored: FactGroups, units: Units): boolean {
  return after.anchors.some((anchor) => {
    const unit = unitOf(anchor);
    // A databook card has a number too, and no place in the story.
    if (unit === null || units.latest(unit[0]) === null) return false;
    const first = firstHeld(stored, unit[0]);
    return first !== null && unit[1] < first;
  });
}

/** Higher than every stored value and dated after them all, on the same
 *  kind of unit: the page reads the values in the story's order. */
function isNextStep(after: Fact, held: readonly Fact[]): boolean {
  const at = after.anchors.length === 1 ? unitOf(after.anchors[0] ?? '') : null;
  if (at === null || typeof after.value !== 'number') return false;
  const value = after.value;
  return held.every((fact) => {
    const last = fact.anchors.length === 1 ? unitOf(fact.anchors[0] ?? '') : null;
    return last !== null && last[0] === at[0] && last[1] < at[1]
      && typeof fact.value === 'number' && fact.value < value;
  });
}

function appliedRule(
  entityType: string,
  change: FactChange,
  stored: FactGroups,
  ctx: ClassifyContext,
): string | undefined {
  const { subject, after } = change;
  if (change.how !== 'added' || after === undefined || !('property' in subject)) return undefined;
  const rule = ctx.rules.applied.find((r) =>
    r.entity_type === entityType && r.property === subject.property
  );
  // A value left as this one came: it may be a correction, not a step.
  if (rule === undefined || change.left !== undefined) return undefined;
  const at = unitOf(after.anchors[0] ?? '');
  // An entity nothing places has no first appearance to protect, and
  // dating it is a human's call.
  if (at === null || firstHeld(stored, at[0]) === null) return undefined;
  if (!after.anchors.every((anchor) => ageOf(anchor, ctx) === 'published')) return undefined;
  return isNextStep(after, stored.get(`property:${subject.property}`) ?? [])
    ? rule.rule
    : undefined;
}

export function classify(
  entityType: string,
  change: FactChange,
  stored: FactGroups,
  ctx: ClassifyContext,
): Verdict {
  const { after, how } = change;
  const ages = new Set((after?.anchors ?? []).map((anchor) => ageOf(anchor, ctx)));
  if (ages.has('unreleased')) return { level: 'flagged', kind: 'unreleased' };
  if (ages.has('recent')) return { level: 'flagged', kind: 'recent_spoiler' };
  if (how === 'disputed') return { level: 'flagged', kind: 'contradiction' };
  if (after !== undefined && comesBeforeFirst(after, stored, ctx.units)) {
    return { level: 'proposed', kind: 'before_first_appearance' };
  }
  if (how !== 'added') return { level: 'proposed', kind: 'correction' };
  const rule = appliedRule(entityType, change, stored, ctx);
  if (rule !== undefined) return { level: 'applied', kind: 'new_value', rule };
  return { level: 'proposed', kind: 'relation' in change.subject ? 'new_link' : 'new_value' };
}
