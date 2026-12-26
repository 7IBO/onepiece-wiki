/**
 * The catalogue and entities every corpus-wide check starts from. A
 * check that runs on a broken catalogue or broken entity files would
 * report noise, so it stops and names the command that explains why.
 */
import { type LoadedEntity, loadEntities } from '../entity-loader.ts';
import { loadSchemas } from '../loader.ts';
import { validateCatalogue, type ValidatedCatalogue } from '../meta-validator.ts';

export async function loadCorpusOrExit(): Promise<{
  readonly validated: ValidatedCatalogue;
  readonly entities: ReadonlyMap<string, LoadedEntity>;
}> {
  const catalogue = await loadSchemas();
  const validated = validateCatalogue(catalogue);
  if (catalogue.errors.length > 0 || validated.errors.length > 0) {
    process.stderr.write('Schema catalogue has errors. Run bun run schema:check.\n');
    process.exit(1);
  }
  const loaded = await loadEntities(validated);
  if (loaded.errors.length > 0) {
    process.stderr.write('Entity files have errors. Run bun run validate.\n');
    process.exit(1);
  }
  return { validated, entities: loaded.entities };
}
