/**
 * bun run fandom:dump <export.xml> [--out DIR]
 *
 * Reads an official copy of the wiki and reports what it holds that we do
 * not, missing characters first (`docs/FANDOM_SYNC.md`). No network, no
 * write to `/data`. The copy stays out of the repository: it is
 * republished nowhere (ADR-107, ADR-149).
 */
import { join } from 'node:path';
import { REPO_ROOT } from '../../../schema-engine/src/paths.ts';
import { inventory, renderInventory } from '../fandom/dump-inventory.ts';
import { openDump } from '../fandom/dump.ts';
import type { FandomRegistry } from '../fandom/registry.ts';

const REGISTRY = join(REPO_ROOT, 'data', 'import', 'fandom-pages.json');
const DEFAULT_OUT = join(REPO_ROOT, 'packages', 'importers', 'reports');

async function main(argv: readonly string[]): Promise<number> {
  const [path, flag, dir, ...rest] = argv;
  const badFlag = flag !== undefined && (flag !== '--out' || dir === undefined);
  if (path === undefined || path.startsWith('--') || badFlag || rest.length > 0) {
    process.stderr.write('Usage: bun run fandom:dump <export.xml> [--out DIR]\n');
    return 1;
  }
  try {
    const registry = await Bun.file(REGISTRY).json() as FandomRegistry;
    const found = inventory(await openDump(path), registry);
    const out = dir ?? DEFAULT_OUT;
    const text = renderInventory(found);
    await Bun.write(join(out, 'fandom-dump.json'), `${JSON.stringify(found, null, 2)}\n`);
    await Bun.write(join(out, 'fandom-dump.md'), text);
    process.stdout.write(`${text}\nwrote ${join(out, 'fandom-dump.json')}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}

process.exitCode = await main(process.argv.slice(2));
