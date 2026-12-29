/**
 * bun run fandom:organizations <export.xml> [--stage]
 *
 * Imports the organizations dated by hand in
 * `data/import/organization-names.json`, from the official copy of the wiki
 * (`docs/FANDOM_SYNC.md`). No network. Without `--stage` it reports and
 * writes nothing. An organization already in the base is left as it is.
 */
import { mapDatedOrganization, OrganizationNames } from '../fandom/dated-organization.ts';
import { datedImportCli } from './dated-import.ts';

await datedImportCli({
  what: 'organizations',
  table: 'organization-names.json',
  rows: (json) => OrganizationNames.parse(json).organizations,
  map: mapDatedOrganization,
}, process.argv.slice(2));
