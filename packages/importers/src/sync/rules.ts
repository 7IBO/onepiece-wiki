/**
 * `data/import/sync-rules.json`: what the daily sync may apply alone.
 * It is data and not code because it moves by measure: a rule enters
 * `applied` once enough of its proposals were accepted by a human
 * (`docs/FANDOM_SYNC.md`).
 */
import { z } from 'zod';

const Id = z.string().regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);

export const SyncRules = z
  .object({
    /** A unit published fewer days ago than this is a recent spoiler. */
    recent_days: z.number().int().positive(),
    /** Types whose next unit is looked for by its numbered page title. */
    numbered: z.array(
      z.object({ rule: Id, entity_type: Id, page: z.string().min(1) }).strict(),
    ),
    /** Properties where a new value, higher and later than every stored
     *  one and cited to a published unit, is applied alone. */
    applied: z.array(z.object({ rule: Id, entity_type: Id, property: Id }).strict()),
  })
  .strict();
export type SyncRules = z.infer<typeof SyncRules>;
export type NumberedRule = SyncRules['numbered'][number];
