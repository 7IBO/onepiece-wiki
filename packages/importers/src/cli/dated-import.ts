/**
 * The loop of the imports dated by hand (`fandom:characters`,
 * `fandom:organizations`, `fandom:locations`): each row of a table names a
 * page of the copy, a mapper turns it into an entity. A page already in the
 * ledger is left as it is.
 */
import { join } from 'node:path';
import { REPO_ROOT } from '../../../schema-engine/src/paths.ts';
import { buildEmitFiles, checkDecisionFiles, type MapperEmit, stageToLocal } from '../emit.ts';
import { citedSourceIds } from '../fandom/cited-sources.ts';
import type { ParsedPage } from '../fandom/client.ts';
import { dumpClient, openDump } from '../fandom/dump.ts';
import {
  buildTitleIndex,
  type FandomRegistry,
  type ImportedPage,
  recordImports,
  type TitleIndex,
} from '../fandom/registry.ts';
import { fetchWithInfobox } from '../fandom/tabs-top.ts';
import { stageCitedSources } from './stage-cited-sources.ts';

const IMPORT_DIR = join(REPO_ROOT, 'data', 'import');
const ENTITIES = join(REPO_ROOT, 'data', 'universes', 'one-piece', 'entities');

/** The entities that carry a chapter of their own. */
async function datedEntities(): Promise<ReadonlySet<string>> {
  const out = new Set<string>();
  for await (const file of new Bun.Glob('*/*.json').scan({ cwd: ENTITIES })) {
    const text = await Bun.file(join(ENTITIES, file)).text();
    if (text.includes('"since": "manga-chapter:')) {
      out.add(file.replace(/\.json$/, '').replace('/', ':'));
    }
  }
  return out;
}

export type DatedImport<Row> = {
  readonly what: string;
  /** The table's file name in `data/import`. */
  readonly table: string;
  readonly rows: (json: unknown) => readonly Row[];
  readonly map: (
    page: ParsedPage,
    row: Row,
    titleIndex: TitleIndex,
    isDated: (entityId: string) => boolean,
  ) => (MapperEmit & { readonly warnings: readonly string[]; }) | null;
};

async function run<Row extends { readonly page: string; }>(
  job: DatedImport<Row>,
  path: string,
  stage: boolean,
): Promise<void> {
  await checkDecisionFiles(REPO_ROOT);
  const rows = job.rows(await Bun.file(join(IMPORT_DIR, job.table)).json());
  const ledger = join(IMPORT_DIR, 'fandom-pages.json');
  const registry = await Bun.file(ledger).json() as FandomRegistry;
  const known = new Set(registry.pages.map((link) => link.page));
  const titleIndex = buildTitleIndex(registry);
  const dated = await datedEntities();
  const client = dumpClient(await openDump(path));

  const importedAt = new Date().toISOString();
  const imported: ImportedPage[] = [];
  const cited = new Set<string>();
  for (const row of rows) {
    if (known.has(row.page)) continue;
    const page = await fetchWithInfobox(client, row.page);
    const mapped = job.map(page, row, titleIndex, (id) => dated.has(id));
    if (mapped === null) throw new Error(`${row.page}: no infobox of its type in the copy`);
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
  process.stdout.write(`${imported.length} ${job.what}${stage ? '' : ' (dry run)'}\n`);
  if (!stage) return;
  await stageCitedSources(cited);
  await Bun.write(ledger, `${JSON.stringify(recordImports(registry, imported), null, 2)}\n`);
}

/** Reads `<export.xml> [--stage]`. Without `--stage` nothing is written. */
export async function datedImportCli<Row extends { readonly page: string; }>(
  job: DatedImport<Row>,
  args: readonly string[],
): Promise<void> {
  const [path, flag, ...rest] = args;
  if (
    path === undefined || path.startsWith('--') || (flag ?? '--stage') !== '--stage'
    || rest.length > 0
  ) {
    process.stderr.write(`Usage: bun run fandom:${job.what} <export.xml> [--stage]\n`);
    process.exitCode = 1;
    return;
  }
  await run(job, path, flag === '--stage');
}
