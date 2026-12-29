/**
 * bun run fandom:locations <export.xml> [--stage]
 *
 * Imports the locations dated by hand in `data/import/location-names.json`,
 * from the official copy of the wiki (`docs/FANDOM_SYNC.md`). No network.
 * Without `--stage` it reports and writes nothing. A location already in the
 * base is left as it is.
 */
import { LocationNames, mapDatedLocation } from '../fandom/dated-location.ts';
import { datedImportCli } from './dated-import.ts';

await datedImportCli({
  what: 'locations',
  table: 'location-names.json',
  rows: (json) => LocationNames.parse(json).locations,
  map: mapDatedLocation,
}, process.argv.slice(2));
