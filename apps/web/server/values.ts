/**
 * An entity's values as its JSON holds them, and the gate each passes
 * at the reader's position. A value of a property the schema marks
 * `spoiler_sensitive` (a status, a bounty) waits like a page nothing
 * dates when nothing places it in the story (ADR-143); any other value
 * shows from its `since`, and always without one.
 */
import type { ValidatedCatalogue } from '@onepiece-wiki/schema-engine';
import type { EntityRow } from './db.ts';
import { isSensitiveValueOpen } from './entry.ts';
import { isSourceVisible, type ProgressCursor } from './progress.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** All entries of one property from an entity's raw data blob. */
export function rawPropertyEntries(
  row: EntityRow,
  propertyId: string,
): readonly Record<string, unknown>[] {
  const properties = row.data['properties'];
  if (!isRecord(properties)) return [];
  const raw = properties[propertyId];
  if (raw === null || raw === undefined) return [];
  const entries = Array.isArray(raw) ? raw : [raw];
  return entries.filter(isRecord);
}

/** Whether the schema marks this property `spoiler_sensitive`. */
export function isSensitive(cat: ValidatedCatalogue, propertyId: string): boolean {
  return cat.propertyTypes.get(propertyId)?.spoiler_sensitive === true;
}

/** Whether one value, anchored at `since` (or nothing), shows at the position. */
export function isValueOpen(since: unknown, sensitive: boolean, cursor: ProgressCursor): boolean {
  const anchor = typeof since === 'string' ? since : null;
  return sensitive ? isSensitiveValueOpen(anchor, cursor) : isSourceVisible(anchor, cursor);
}

/** The entries of one property that show at the position, in their order. */
export function visibleRawEntries(
  row: EntityRow,
  propertyId: string,
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
): readonly Record<string, unknown>[] {
  const sensitive = isSensitive(cat, propertyId);
  return rawPropertyEntries(row, propertyId).filter((entry) =>
    isValueOpen(entry['since'], sensitive, cursor)
  );
}

/** Latest scalar `value` of a property that shows at the position, or null. */
export function latestRawValue(
  row: EntityRow,
  propertyId: string,
  cat: ValidatedCatalogue,
  cursor: ProgressCursor,
): unknown {
  const entries = visibleRawEntries(row, propertyId, cat, cursor);
  return entries[entries.length - 1]?.['value'] ?? null;
}

/**
 * Latest scalar `value` of a property, read without a position: for what
 * identifies a page (a chapter's number, an image's size), the same for
 * every reader. The page itself is gated, not these.
 */
export function lastRawValue(row: EntityRow, propertyId: string): unknown {
  const entries = rawPropertyEntries(row, propertyId);
  return entries[entries.length - 1]?.['value'] ?? null;
}
