/**
 * bun run fandom:characters <export.xml> [--stage]
 *
 * Imports the characters whose names are dated by hand in
 * `data/import/character-names.json`, from the official copy of the wiki
 * (`docs/FANDOM_SYNC.md`). No network. Without `--stage` it reports and
 * writes nothing. A character already in the base is left as it is.
 */
import { CharacterNames, mapDatedCharacter } from '../fandom/dated-character.ts';
import { datedImportCli } from './dated-import.ts';

await datedImportCli({
  what: 'characters',
  table: 'character-names.json',
  rows: (json) => CharacterNames.parse(json).characters,
  map: (page, row, titleIndex, isDated) => mapDatedCharacter(page, row, { titleIndex }, isDated),
}, process.argv.slice(2));
