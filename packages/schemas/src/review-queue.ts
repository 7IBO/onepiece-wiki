/**
 * The review queue's two rules (ADR-140): one item per subject, the
 * newer replacing the older, and one reading order for everyone who
 * reads it (the atelier, the daily recap).
 */
import { type QueueFile, type QueueItem, SPOILER_QUEUE_KINDS, subjectKey } from './review.ts';

/** `file` with `item` added, replacing an older item on its subject. */
export function upsertQueueItem(
  file: QueueFile | undefined,
  entity: QueueFile['entity'],
  item: QueueItem,
): QueueFile {
  const items = file?.items ?? [];
  const key = subjectKey(item.subject);
  const existing = items.find((i) => subjectKey(i.subject) === key);
  if (existing !== undefined && Date.parse(existing.created_at) > Date.parse(item.created_at)) {
    return file ?? { entity, items: [existing] };
  }
  return {
    ...file,
    entity,
    items: [...items.filter((i) => subjectKey(i.subject) !== key), item],
  };
}

export type QueueEntry = { readonly entity: string; readonly item: QueueItem; };

/**
 * Flagged before proposed, then what touches a recent spoiler, then the
 * entities that appear most, then the oldest first, so nothing waits
 * forever behind newer items.
 */
export function rankQueue(
  entries: readonly QueueEntry[],
  appearances: (entity: string) => number,
): QueueEntry[] {
  const level = (e: QueueEntry): number => (e.item.level === 'flagged' ? 0 : 1);
  const spoiler = (e: QueueEntry): number => (SPOILER_QUEUE_KINDS.includes(e.item.kind) ? 0 : 1);
  return [...entries].sort((a, b) =>
    level(a) - level(b)
    || spoiler(a) - spoiler(b)
    || appearances(b.entity) - appearances(a.entity)
    || Date.parse(a.item.created_at) - Date.parse(b.item.created_at)
    || a.entity.localeCompare(b.entity)
  );
}
