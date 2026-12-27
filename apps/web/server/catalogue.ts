/**
 * Schema catalogue for the public reader app. Labels are never
 * hardcoded: they are re-read from the schema files under `/data`
 * through schema-engine, like the dashboard (ADR-019).
 *
 * The engine names the files by paths computed from its own module,
 * which mean nothing once Next.js has bundled it; this keeps the
 * `data/…` part and reads it under the repository found from the
 * working directory (traced into the function, `next.config.ts`).
 * Loaded once per process. The atelier's registry and review queue
 * (ADR-140) are never read here.
 */
import {
  type DataSource,
  fsDataSource,
  loadSchemas,
  validateCatalogue,
  type ValidatedCatalogue,
} from '@onepiece-wiki/schema-engine';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** The `data/…` part of an absolute path, or the path itself. */
function dataRelative(path: string): string {
  const norm = path.replace(/\\/g, '/');
  const at = norm.lastIndexOf('/data/');
  return at >= 0 ? norm.slice(at + 1) : norm;
}

/** The nearest folder at or above the working directory holding `data/schemas`. */
function findRepoRoot(): string {
  let dir = process.cwd();
  for (;;) {
    if (existsSync(resolve(dir, 'data', 'schemas'))) return dir;
    const parent = resolve(dir, '..');
    if (parent === dir) return process.cwd();
    dir = parent;
  }
}

function rootedSource(root: string): DataSource {
  const onDisk = (path: string): string => resolve(root, dataRelative(path));
  return {
    listJsonFiles: async (dir) => await fsDataSource.listJsonFiles(onDisk(dir)),
    readTextFile: async (path) => await fsDataSource.readTextFile(onDisk(path)),
    listSubdirectories: async (dir) => await fsDataSource.listSubdirectories(onDisk(dir)),
  };
}

let cached: Promise<ValidatedCatalogue> | null = null;
let loaded: ValidatedCatalogue | null = null;

/** Load (once per process) and meta-validate the full schema catalogue. */
export function getCatalogue(): Promise<ValidatedCatalogue> {
  cached ??= loadSchemas(rootedSource(findRepoRoot())).then(validateCatalogue).then((cat) => {
    loaded = cat;
    return cat;
  });
  return cached;
}

/**
 * The catalogue once `getCatalogue` has loaded it, for the spoiler
 * checks that cannot wait (`entry.ts`); null before, and they then take
 * the safe side. Every page and list awaits `getCatalogue` first.
 */
export function loadedCatalogue(): ValidatedCatalogue | null {
  return loaded;
}
