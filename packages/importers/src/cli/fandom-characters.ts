/**
 * bun run fandom:characters <export.xml> [--stage]
 *
 * Imports the characters whose names are dated by hand in
 * `data/import/character-names.json`, from the official copy of the wiki
 * (`docs/FANDOM_SYNC.md`). No network. Without `--stage` it reports and
 * writes nothing. A character already in the base is left as it is.
 */
import { join } from 'node:path';
import { REPO_ROOT } from '../../../schema-engine/src/paths.ts';
import { buildEmitFiles, checkDecisionFiles, stageToLocal } from '../emit.ts';
import { citedSourceIds } from '../fandom/cited-sources.ts';
import { CharacterNames, mapDatedCharacter } from '../fandom/dated-character.ts';
import { dumpClient, openDump } from '../fandom/dump.ts';
import {
  buildTitleIndex,
  type FandomRegistry,
  type ImportedPage,
  recordImports,
} from '../fandom/registry.ts';
import { fetchWithInfobox } from '../fandom/tabs-top.ts';
import { loadVocabularyIndexes } from '../fandom/vocabulary.ts';
import { stageCitedSources } from './stage-cited-sources.ts';

const IMPORT_DIR = join(REPO_ROOT, 'data', 'import');
const ENTITIES = join(REPO_ROOT, 'data', 'universes', 'one-piece', 'entities');

/** The first chapter each entity is dated by, for those that are. */
async function datedEntities(): Promise<ReadonlyMap<string, string>> {
  const out = new Map<string, string>();
  for await (const file of new Bun.Glob('*/*.json').scan({ cwd: ENTITIES })) {
    const text = await Bun.file(join(ENTITIES, file)).text();
    const chapters = [...text.matchAll(/"since": "manga-chapter:(\d+)"/g)].map((m) => Number(m[1]));
    if (chapters.length === 0) continue;
    out.set(
      file.replace(/\.json$/, '').replace('/', ':'),
      `manga-chapter:${Math.min(...chapters)}`,
    );
  }
  return out;
}

async function run(path: string, stage: boolean): Promise<void> {
  await checkDecisionFiles(REPO_ROOT);
  const table = CharacterNames.parse(
    await Bun.file(join(IMPORT_DIR, 'character-names.json')).json(),
  );
  const ledger = join(IMPORT_DIR, 'fandom-pages.json');
  const registry = await Bun.file(ledger).json() as FandomRegistry;
  const known = new Set(registry.pages.map((link) => link.page));
  const occupations = (await loadVocabularyIndexes(REPO_ROOT)).get('occupations');
  const ctx = {
    titleIndex: buildTitleIndex(registry),
    ...(occupations === undefined ? {} : { occupations }),
  };
  const dated = await datedEntities();
  const client = dumpClient(await openDump(path));

  const importedAt = new Date().toISOString();
  const imported: ImportedPage[] = [];
  const cited = new Set<string>();
  for (const character of table.characters) {
    if (known.has(character.page)) continue;
    const page = await fetchWithInfobox(client, character.page);
    const mapped = mapDatedCharacter(page, character, ctx, (id) => dated.get(id) ?? null);
    if (mapped === null) throw new Error(`${character.page}: no character infobox in the copy`);
    process.stdout.write(`${mapped.entity.id}\n`);
    for (const warning of mapped.warnings) process.stdout.write(`  ${warning}\n`);
    imported.push({
      entityId: mapped.entity.id,
      page: page.title,
      pageId: page.pageId,
      ...(page.revId === undefined ? {} : { revId: page.revId }),
      importedAt,
    });
    for (const id of citedSourceIds(mapped)) cited.add(id);
    if (!stage) continue;
    const { skipped } = await stageToLocal(buildEmitFiles(mapped), { repoRoot: REPO_ROOT });
    for (const file of skipped) throw new Error(`${file.path}: ${file.reason}`);
  }
  process.stdout.write(`${imported.length} characters${stage ? '' : ' (dry run)'}\n`);
  if (!stage) return;
  await stageCitedSources(cited);
  await Bun.write(ledger, `${JSON.stringify(recordImports(registry, imported), null, 2)}\n`);
}

const [path, flag, ...rest] = process.argv.slice(2);
if (
  path === undefined || path.startsWith('--') || (flag ?? '--stage') !== '--stage'
  || rest.length > 0
) {
  process.stderr.write('Usage: bun run fandom:characters <export.xml> [--stage]\n');
  process.exitCode = 1;
} else {
  await run(path, flag === '--stage');
}
