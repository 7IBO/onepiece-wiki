import { REPO_ROOT } from '../../../schema-engine/src/paths.ts';
import { buildEmitFiles, stageToLocal } from '../emit.ts';
import { stubForCitedSource } from '../fandom/cited-sources.ts';

/**
 * Write a stub for every cited source (`databook-card:1049`,
 * `sbs:volume-90`) the corpus does not hold yet.
 *
 * Without it a relation whose `since` cites such a source is a
 * dangling reference, and `check:references` refuses the corpus.
 * Written AFTER the entities and never with `--overwrite`: a card
 * already filled in by hand must not fall back to its stub.
 */
export async function stageCitedSources(citedSources: ReadonlySet<string>): Promise<void> {
  if (citedSources.size === 0) return;
  let written = 0;
  for (const sourceId of [...citedSources].sort()) {
    const stub = stubForCitedSource(sourceId);
    if (stub === null) continue;
    // eslint-disable-next-line no-await-in-loop
    const staged = await stageToLocal(buildEmitFiles(stub), {
      repoRoot: REPO_ROOT,
      overwrite: false,
    });
    written += staged.written.length;
  }
  if (written > 0) {
    process.stdout.write(
      `  sources citees : ${written} fichier(s) ecrit(s) pour ${citedSources.size} source(s)\n`,
    );
  }
}
