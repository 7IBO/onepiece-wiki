/**
 * The contributor-workflow files that sit beside a universe's entities
 * (ADR-140): the allow-list of external sources, the decisions a human
 * settled about an entity, and the review queue of what still waits.
 * None of them is read by the public site.
 */
import { z } from 'zod';
import { DataLocale, EntityId, IsoDate, Slug, SourceRef } from './primitives.ts';

/** Where a source's pages start. Fandom's English and French wikis share
 *  one host, so a source is told by the start of its URLs, not its host. */
const UrlPrefix = z
  .string()
  .regex(/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}\/(?:[^\s?#]*\/)?$/, 'an https URL ending with "/"');

/** Absent is the only value it refuses: `null`, `0` and `""` are values. */
const JsonValue = z.unknown().refine((v) => v !== undefined, 'a value is required');

export const ExternalSourceUse = z.enum(['provenance', 'comparison']);
export type ExternalSourceUse = z.infer<typeof ExternalSourceUse>;

export const ExternalSource = z
  .object({
    id: Slug,
    name: z.string().min(1),
    url_prefixes: z.array(UrlPrefix).min(1),
    licence: z.string().min(1),
    use: ExternalSourceUse,
    derived_from: Slug.optional(),
  })
  .strict();
export type ExternalSource = z.infer<typeof ExternalSource>;

export const ExternalSourcesFile = z
  .object({
    $schema: z.string().optional(),
    sources: z.array(ExternalSource).min(1),
  })
  .strict()
  .superRefine((file, ctx) => {
    const ids = new Set<string>();
    const prefixes = new Map<string, string>();
    for (const [i, source] of file.sources.entries()) {
      if (ids.has(source.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sources', i, 'id'],
          message: `"${source.id}" is listed twice`,
        });
      }
      ids.add(source.id);
      for (const prefix of source.url_prefixes) {
        const owner = prefixes.get(prefix);
        if (owner !== undefined) {
          ctx.addIssue({
            code: 'custom',
            path: ['sources', i, 'url_prefixes'],
            message: `"${prefix}" already belongs to "${owner}"`,
          });
        }
        prefixes.set(prefix, source.id);
      }
    }
    for (const [i, source] of file.sources.entries()) {
      if (source.derived_from !== undefined && !ids.has(source.derived_from)) {
        ctx.addIssue({
          code: 'custom',
          path: ['sources', i, 'derived_from'],
          message: `"${source.derived_from}" is not a listed source`,
        });
      }
    }
  });
export type ExternalSourcesFile = z.infer<typeof ExternalSourcesFile>;

/** The listed source a URL belongs to: the longest prefix wins, so a
 *  French Fandom page is not taken for an English one. */
export function sourceOfUrl(
  url: string,
  sources: readonly ExternalSource[],
): ExternalSource | undefined {
  let best: ExternalSource | undefined;
  let bestLength = 0;
  for (const source of sources) {
    for (const prefix of source.url_prefixes) {
      if (url.startsWith(prefix) && prefix.length > bestLength) {
        best = source;
        bestLength = prefix.length;
      }
    }
  }
  return best;
}

/** What a decision or a queue item is about. */
export const ReviewSubject = z.union([
  z.object({ property: Slug }).strict(),
  z.object({ relation: Slug, target: EntityId }).strict(),
  z.object({ entity: z.literal(true) }).strict(),
]);
export type ReviewSubject = z.infer<typeof ReviewSubject>;

/** One string per subject, so two items about the same thing collide. */
export function subjectKey(subject: ReviewSubject): string {
  if ('property' in subject) return `property:${subject.property}`;
  if ('relation' in subject) return `relation:${subject.relation}:${subject.target}`;
  return 'entity';
}

const Settled = {
  decided_on: IsoDate,
  reason: z.string().min(1),
};

/** `value` is the entry's `value`, or its `value_key` for a translated
 *  value; `since` narrows the decision to the entry at that source. */
const ValueDecision = z
  .object({
    verdict: z.enum(['keep', 'reject']),
    property: Slug,
    value: JsonValue,
    since: SourceRef.optional(),
    ...Settled,
  })
  .strict();

const RelationDecision = z
  .object({
    verdict: z.enum(['keep', 'reject']),
    relation: Slug,
    target: EntityId,
    ...Settled,
  })
  .strict();

const DistinctDecision = z
  .object({
    verdict: z.literal('distinct'),
    other: EntityId,
    ...Settled,
  })
  .strict();

export const Decision = z.union([ValueDecision, RelationDecision, DistinctDecision]);
export type Decision = z.infer<typeof Decision>;
export type ValueDecision = z.infer<typeof ValueDecision>;
export type RelationDecision = z.infer<typeof RelationDecision>;

export const DecisionFile = z
  .object({
    $schema: z.string().optional(),
    entity: EntityId,
    decisions: z.array(Decision).min(1),
  })
  .strict();
export type DecisionFile = z.infer<typeof DecisionFile>;

export const QueueLevel = z.enum(['flagged', 'proposed']);
export type QueueLevel = z.infer<typeof QueueLevel>;

export const QueueKind = z.enum([
  // flagged: waits for a decision, nothing changes before it
  'contradiction',
  'recent_spoiler',
  'unreleased',
  'rename',
  // proposed: one click accepts or rejects
  'correction',
  'new_value',
  'new_link',
  'merge',
  'new_entity',
  'appearance_type',
  'name',
  'before_first_appearance',
]);
export type QueueKind = z.infer<typeof QueueKind>;

/** Kinds that touch what a reader may not have reached yet. */
export const SPOILER_QUEUE_KINDS: readonly QueueKind[] = ['recent_spoiler', 'unreleased'];

/** Where one source states the fact: a page, its revision, and what it
 *  says as a value of ours. Never its words (ADR-107: no prose of a
 *  source is committed), and nothing at all of a comparison source but
 *  the page (`check:review`). */
export const Evidence = z
  .object({
    source: Slug,
    url: z.string().url(),
    revision: z.number().int().positive().optional(),
    says: JsonValue.optional(),
    read_at: z.string().datetime(),
  })
  .strict();
export type Evidence = z.infer<typeof Evidence>;

const NamesByLocale = z.record(DataLocale, z.string().min(1));

/** The names behind the translation keys of `current` and `proposed`: a
 *  title corrected in one language keeps its key, so the key alone would
 *  not say what changed. */
const ItemTexts = z
  .object({ current: NamesByLocale.optional(), proposed: NamesByLocale.optional() })
  .strict();

export const QueueItem = z
  .object({
    subject: ReviewSubject,
    level: QueueLevel,
    kind: QueueKind,
    current: JsonValue.optional(),
    proposed: JsonValue.optional(),
    since: SourceRef.optional(),
    texts: ItemTexts.optional(),
    evidence: z.array(Evidence),
    created_at: z.string().datetime(),
  })
  .strict();
export type QueueItem = z.infer<typeof QueueItem>;

export const QueueFile = z
  .object({
    $schema: z.string().optional(),
    entity: EntityId,
    items: z.array(QueueItem).min(1),
  })
  .strict()
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    for (const [i, item] of file.items.entries()) {
      const key = subjectKey(item.subject);
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'subject'],
          message: `a second item about ${key}: the newer one replaces the older`,
        });
      }
      seen.add(key);
    }
  });
export type QueueFile = z.infer<typeof QueueFile>;
