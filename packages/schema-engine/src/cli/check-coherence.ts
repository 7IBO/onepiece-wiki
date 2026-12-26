/**
 * bun run check:coherence — cross-entity consistency rules beyond
 * single-file validation and bare reference existence. Errors fail the
 * build; warnings are printed but non-fatal.
 */
import { checkCoherence, checkEntityVersions, checkSchemaCoherence } from '../coherence.ts';
import { checkUniverseScopes } from '../universe.ts';
import { loadCorpusOrExit } from './load-corpus.ts';

const { validated, entities } = await loadCorpusOrExit();

const findings = [
  ...checkSchemaCoherence(validated),
  ...checkUniverseScopes(validated),
  ...checkCoherence(entities, validated),
  ...checkEntityVersions(entities, validated),
];
const errors = findings.filter((f) => f.severity === 'error');
const warnings = findings.filter((f) => f.severity === 'warning');

for (const f of warnings) {
  process.stderr.write(`[warn] [${f.code}] ${f.source}\n  ${f.message}\n  at ${f.path}\n`);
}
for (const f of errors) {
  process.stderr.write(`[error] [${f.code}] ${f.source}\n  ${f.message}\n  at ${f.path}\n`);
}

if (errors.length > 0) {
  process.stderr.write(
    `\n${errors.length} coherence error(s), ${warnings.length} warning(s).\n`,
  );
  process.exit(1);
}

process.stdout.write(
  `OK: ${entities.size} entities coherent`
    + (warnings.length > 0 ? ` (${warnings.length} warning(s)).\n` : '.\n'),
);
