/**
 * bun run check:review — the review files of each universe (ADR-140).
 * Blocks on a malformed file, an unknown id and a URL outside the list
 * of external sources; reports, without blocking, the candidates the
 * daily sync turns into queue items.
 */
import { join } from 'node:path';
import { fsDataSource } from '../data-source.ts';
import { UNIVERSES_DIR } from '../paths.ts';
import { findReviewCandidates } from '../review-candidates.ts';
import { checkReviewFiles, loadReviewFiles } from '../review-files.ts';
import { loadCorpusOrExit } from './load-corpus.ts';

const { validated, entities } = await loadCorpusOrExit();

/** English text of every translation key of a universe. */
async function englishTexts(universe: string): Promise<Map<string, string>> {
  const texts = new Map<string, string>();
  const root = join(UNIVERSES_DIR, universe, 'translations', 'en');
  for (const type of await fsDataSource.listSubdirectories(root)) {
    for (const path of await fsDataSource.listJsonFiles(join(root, type))) {
      const raw = await fsDataSource.readTextFile(path);
      if (raw === null) continue;
      for (const [key, text] of Object.entries(JSON.parse(raw) as Record<string, unknown>)) {
        if (typeof text === 'string') texts.set(key, text);
      }
    }
  }
  return texts;
}

let errors = 0;
for (const universe of await fsDataSource.listSubdirectories(UNIVERSES_DIR)) {
  const { files, findings: loadFindings } = await loadReviewFiles(universe);
  const findings = [...loadFindings, ...checkReviewFiles(files, entities, validated, universe)];
  for (const f of findings) {
    process.stderr.write(`[error] [${f.code}] ${f.path}\n  ${f.message}\n`);
  }
  errors += findings.length;

  const texts = await englishTexts(universe);
  const candidates = findReviewCandidates(
    entities,
    validated,
    (key) => texts.get(key),
    files.decisions,
  );
  const byKind = new Map<string, number>();
  for (const c of candidates) byKind.set(c.kind, (byKind.get(c.kind) ?? 0) + 1);
  process.stdout.write(
    `${universe}: ${files.decisions.size} decision file(s), ${files.queue.size} queue file(s); `
      + `queue candidates: ${[...byKind].map(([k, n]) => `${n} ${k}`).join(', ') || 'none'}.\n`,
  );
  if (process.argv.includes('--candidates')) {
    for (const c of candidates) process.stdout.write(`  [${c.kind}] ${c.entity}: ${c.message}\n`);
  }
}

if (errors > 0) {
  process.stderr.write(`\n${errors} review error(s).\n`);
  process.exit(1);
}
