/**
 * The links between the neighbours of a page, for the map of its
 * Relations tab: gated like every other link (`isEdgeVisible`, on both
 * ends), since « these two are family » is a fact of its own.
 */
// Namespace import: see the note in `views.ts`.
import * as db from './db.ts';
import { isEdgeVisible, isEntityIdVisible } from './entry.ts';
import type { ProgressCursor } from './progress.ts';
import type { Locale } from './views.ts';

export type NeighbourEdge = {
  readonly from: string;
  readonly to: string;
  readonly label: string;
};

export function linksAmong(
  ids: readonly string[],
  locale: Locale,
  cursor: ProgressCursor,
): readonly NeighbourEdge[] {
  if (ids.length < 2) return [];
  // A family link is written on both sides: the map draws one line for it.
  const drawn = new Set<string>();
  return db.listLinksAmong(ids)
    .filter((edge) => {
      if (!isEdgeVisible(edge, cursor) || !isEntityIdVisible(edge.source_entity_id, cursor)) {
        return false;
      }
      const ends = [edge.source_entity_id, edge.target_entity_id].sort().join(' ');
      const key = `${edge.relation_type} ${ends}`;
      if (drawn.has(key)) return false;
      drawn.add(key);
      return true;
    })
    .map((edge) => ({
      from: edge.source_entity_id,
      to: edge.target_entity_id,
      label: edge.label?.[locale] ?? edge.label?.['en'] ?? edge.relation_type,
    }));
}
