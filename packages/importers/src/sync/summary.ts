/** The plan of a sync run, as a person reads it. */
import type { ReviewSubject } from '@onepiece-wiki/schemas';
import type { SyncWrites } from './apply.ts';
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
  const { item, emit } = change;
  const { texts } = item;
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

/** GitHub refuses a pull request text over 65,536 characters. */
const MAX_BLOCK = 60_000;

/** The plan and what was written, as the data pull request's text. The
 *  wiki's words stay in a code block, where they can mention no one. */
export function renderPullRequest(plan: SyncPlan, writes: SyncWrites): string {
  const held = writes.held.map((h) => `  ${h.entity}: ${h.why}`);
  const unread = plan.unread.map((u) => `  ${u.entity}: ${u.note}`);
  const block = [
    renderPlan(plan),
    '',
    `NOT WRITTEN (${held.length})`,
    ...held,
    '',
    `NEW VALUES NO MAPPER COULD READ (${unread.length})`,
    ...unread,
  ].join('\n');
  return [
    'What Fandom changed on the pages we follow, compared with what we imported.',
    '',
    `- Applied alone: ${writes.applied}.`,
    `- In the review queue: ${writes.queued}. Merging this pull request accepts none of them.`,
    `- Not written this time, and read again by the next run: ${writes.held.length}.`,
    '',
    'Each run starts again from `main` and replaces this branch: put no commit of yours on it.',
    'The levels are explained in `docs/FANDOM_SYNC.md`.',
    '',
    '```text',
    block.replaceAll('```', "'''").slice(0, MAX_BLOCK),
    '```',
    '',
  ].join('\n');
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
