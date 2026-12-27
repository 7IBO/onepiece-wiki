/**
 * Where a chapter or an episode falls in the scale of arcs. Pure, so the
 * header (server) and the position sheet (browser) name it the same way.
 */
import type { ProgressArcView, ProgressPickerView } from '../../server/views';
import type { Axis } from './position';

export function arcAt(picker: ProgressPickerView, axis: Axis, n: number): ProgressArcView | null {
  for (const saga of picker.sagas) {
    for (const arc of saga.arcs) {
      const range = arc.range[axis];
      if (range !== null && n >= range[0] && n <= range[1]) return arc;
    }
  }
  return null;
}
