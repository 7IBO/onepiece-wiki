/**
 * bun run data-sync [--days N | --since ISO] [--out DIR]
 *
 * Reads what Fandom changed on the pages we follow and sorts it into
 * applied, proposed and flagged (`docs/FANDOM_SYNC.md`). It writes a
 * report, never `/data`. Exit 0 on a finished reading whatever it found,
 * 1 on a bad flag, an unreachable wiki or a malformed file.
 */
import { join } from 'node:path';
import { loadCorpusOrExit } from '../../../schema-engine/src/cli/load-corpus.ts';
import { REPO_ROOT, UNIVERSES_DIR } from '../../../schema-engine/src/paths.ts';
import { loadReviewFiles } from '../../../schema-engine/src/review-files.ts';
import { FandomClient } from '../fandom/client.ts';
import { buildMappers } from '../fandom/crawl.ts';
import { buildTitleIndex, type FandomRegistry } from '../fandom/registry.ts';
import { loadVocabularyIndexes } from '../fandom/vocabulary.ts';
import { parseSyncArgs, type SyncArgs } from '../sync/args.ts';
import { corpusOnDisk } from '../sync/corpus.ts';
import { planSync } from '../sync/plan.ts';
import { SyncRules } from '../sync/rules.ts';
import { renderPlan } from '../sync/summary.ts';

const UNIVERSE = 'one-piece';
const SOURCE = 'fandom-en';
const IMPORT_DIR = join(REPO_ROOT, 'data', 'import');
const DEFAULT_OUT = join(REPO_ROOT, 'packages', 'importers', 'reports');
const USAGE = 'Usage: bun run data-sync [--days N | --since ISO] [--out DIR]\n';

async function run(args: SyncArgs, now: Date): Promise<void> {
  const rules = SyncRules.parse(await Bun.file(join(IMPORT_DIR, 'sync-rules.json')).json());
  const registry = await Bun.file(join(IMPORT_DIR, 'fandom-pages.json')).json() as FandomRegistry;
  const { entities } = await loadCorpusOrExit();
  const review = await loadReviewFiles(UNIVERSE);
  const [broken] = review.findings;
  // A decision that cannot be read could be one this run would undo.
  if (broken !== undefined) throw new Error(`${broken.path}: ${broken.message}`);
  const vocabularies = await loadVocabularyIndexes(REPO_ROOT);
  const titleIndex = buildTitleIndex(registry);
  const occupations = vocabularies.get('occupations');

  const plan = await planSync({
    client: new FandomClient(),
    registry,
    corpus: corpusOnDisk(join(UNIVERSES_DIR, UNIVERSE), entities, review.files.decisions, rules),
    mappers: buildMappers(
      { titleIndex, ...(occupations === undefined ? {} : { occupations }) },
      { titleIndex, vocabularies },
    ),
    rules,
    source: SOURCE,
    since: args.since.toISOString(),
    now: now.toISOString(),
    log: (line) => process.stdout.write(`  ${line}\n`),
  });
  const path = join(args.out ?? DEFAULT_OUT, 'data-sync.json');
  await Bun.write(path, `${JSON.stringify(plan, null, 2)}\n`);
  process.stdout.write(`\n${renderPlan(plan)}\n\nwrote ${path}\n`);
}

async function main(): Promise<number> {
  const now = new Date();
  let args: SyncArgs;
  try {
    args = parseSyncArgs(process.argv.slice(2), now);
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`);
    return 1;
  }
  try {
    await run(args, now);
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

process.exitCode = await main();
