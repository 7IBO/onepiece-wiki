/** The plan of a sync run, as a person reads it. */
import type { ReviewSubject } from '@onepiece-wiki/schemas';
import type { Level } from './classify.ts';
import type { SyncChange, SyncPlan } from './plan.ts';

/** Flagged first: it is what waits for a decision. */
const LEVELS: readonly Level[] = ['flagged', 'applied', 'proposed'];

function about(subject: ReviewSubject): string {
  if ('property' in subject) return subject.property;
  if ('relation' in subject) return `${subject.relation} ${subject.target}`;
  return 'page';
}

function shown(value: unknown, text: string | undefined): string {
  if (text !== undefined) return `"${text}"`;
  return value === undefined ? 'nothing' : JSON.stringify(value);
}

function line(change: SyncChange, unread: ReadonlySet<string>): string {
  const { item, texts, emit } = change;
  const locale = change.locale ?? 'en';
  const why = change.rule ?? item.kind;
  if (emit !== undefined) return `  ${change.entity} [${why}] new page "${change.page}"`;
  const before = shown(item.current, texts?.current?.[locale]);
  if (item.current !== undefined && item.proposed === undefined) {
    // The page may state it still, in a form no mapper reads.
    const doubt = unread.has(change.entity) ? ' (a new value there is unread)' : '';
    return `  ${change.entity} [${why}] ${about(item.subject)}: ${before} left the page${doubt}`;
  }
  const after = shown(item.proposed, texts?.proposed?.[locale]);
  const was = change.held_at === undefined || change.held_at === item.since
    ? ''
    : ` (ours at ${change.held_at})`;
  const at = item.since === undefined ? was : ` at ${item.since}${was}`;
  const inLocale = change.locale === undefined ? '' : ` (${locale})`;
  const left = change.left === undefined
    ? ''
    : `, and the page no longer shows ${change.left.map((v) => JSON.stringify(v)).join(', ')}`;
  return `  ${change.entity} [${why}] ${about(item.subject)}${inLocale}: `
    + `${before} -> ${after}${at}${left}`;
}

export function renderPlan(plan: SyncPlan): string {
  const { counts } = plan;
  const lines = [
    `Fandom since ${plan.since}: ${counts.recent_changes} change(s), `
    + `${counts.pages_followed} page(s) we follow, `
    + `${counts.pages_without_infobox} without an infobox we read.`,
  ];
  const unread = new Set(plan.unread.map((u) => u.entity));
  for (const level of LEVELS) {
    const changes = plan.changes.filter((c) => c.level === level);
    lines.push(
      '',
      `${level.toUpperCase()} (${changes.length})`,
      ...changes.map((c) => line(c, unread)),
    );
  }
  lines.push('', `NOT JUDGED (${plan.problems.length})`);
  for (const p of plan.problems) lines.push(`  ${p.entity} [${p.why}] "${p.page}"`);
  lines.push(
    '',
    `${counts.already_settled} change(s) a human already settled, left out. `
      + `${plan.unread.length} new value(s) no mapper could read (see the JSON).`,
  );
  return lines.join('\n');
}
