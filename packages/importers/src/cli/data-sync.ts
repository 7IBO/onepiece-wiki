/**
 * bun run data-sync [--days N | --since ISO | --behind | --write] [--out DIR]
 *
 * Reads what Fandom changed on the pages we follow and sorts it into
 * applied, proposed and flagged (`docs/FANDOM_SYNC.md`). Without
 * `--write` it writes a report, never `/data`. Exit 0 on a finished
 * reading whatever it found; 1 on a bad flag, an unreachable wiki, a
 * malformed file or too many changes at once, with nothing written.
 */
import { EntityId, type QueueFile } from '@onepiece-wiki/schemas';
import { join } from 'node:path';
import { loadCorpusOrExit } from '../../../schema-engine/src/cli/load-corpus.ts';
import { REPO_ROOT, UNIVERSES_DIR } from '../../../schema-engine/src/paths.ts';
import { checkReviewFiles, loadReviewFiles } from '../../../schema-engine/src/review-files.ts';
import { FandomClient } from '../fandom/client.ts';
import { buildMappers } from '../fandom/crawl.ts';
import { buildTitleIndex, type FandomRegistry } from '../fandom/registry.ts';
import { loadVocabularyIndexes } from '../fandom/vocabulary.ts';
import { applyPlan, tooMuch } from '../sync/apply.ts';
import { parseSyncArgs, type SyncArgs } from '../sync/args.ts';
import { corpusOnDisk, entityFiles } from '../sync/corpus.ts';
import { planSync } from '../sync/plan.ts';
import { SyncRules } from '../sync/rules.ts';
import { renderPlan, renderPullRequest } from '../sync/summary.ts';

const UNIVERSE = 'one-piece';
const SOURCE = 'fandom-en';
const IMPORT_DIR = join(REPO_ROOT, 'data', 'import');
const DEFAULT_OUT = join(REPO_ROOT, 'packages', 'importers', 'reports');
const REGISTRY = join(IMPORT_DIR, 'fandom-pages.json');
const USAGE =
  'Usage: bun run data-sync [--days N | --since ISO | --behind | --write] [--out DIR]\n';

async function run(args: SyncArgs, now: Date): Promise<void> {
  const rules = SyncRules.parse(await Bun.file(join(IMPORT_DIR, 'sync-rules.json')).json());
  const registry = await Bun.file(REGISTRY).json() as FandomRegistry;
  const { validated, entities } = await loadCorpusOrExit();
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
    scope: args.scope,
    since: args.since.toISOString(),
    now: now.toISOString(),
    log: (line) => process.stdout.write(`  ${line}\n`),
  });
  const out = args.out ?? DEFAULT_OUT;
  await Bun.write(join(out, 'data-sync.json'), `${JSON.stringify(plan, null, 2)}\n`);
  process.stdout.write(`\n${renderPlan(plan)}\n\nwrote ${join(out, 'data-sync.json')}\n`);
  if (!args.write) return;

  const queue = (id: string): QueueFile | undefined => {
    const file = review.files.queue.get(id);
    return file === undefined ? undefined : { entity: file.entity, items: file.items };
  };
  const refused = tooMuch(plan, registry.pages.length, queue);
  if (refused !== null) throw new Error(refused);
  const alone = plan.changes.filter((c) => c.level === 'applied').map((c) => c.entity);
  const files = await entityFiles(entities, alone);
  const writes = applyPlan(plan, {
    universe: UNIVERSE,
    registry,
    entity: (id) => files.get(id),
    queue,
    refusal: (id, item) => {
      const file = { entity: EntityId.parse(id), items: [item], path: id };
      const alongside = new Map([[id, file]]);
      const one = { sources: review.files.sources, decisions: new Map(), queue: alongside };
      return checkReviewFiles(one, entities, validated, UNIVERSE)
        .find((f) => f.path === id)?.message ?? null;
    },
  }, SOURCE);
  for (const [path, content] of writes.files) {
    const file = Bun.file(join(REPO_ROOT, path));
    // eslint-disable-next-line no-await-in-loop
    await (content === null ? file.delete() : Bun.write(file, content));
  }
  await Bun.write(REGISTRY, `${JSON.stringify(writes.registry, null, 2)}\n`);
  await Bun.write(join(out, 'data-sync.md'), renderPullRequest(plan, writes));
  process.stdout.write(
    `applied ${writes.applied}, queued ${writes.queued}, held ${writes.held.length}, `
      + `${writes.files.size} data file(s) written\n`,
  );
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
