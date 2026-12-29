import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import {
  type DatedOrganization,
  mapDatedOrganization,
  OrganizationNames,
} from '../src/fandom/dated-organization.ts';

const PAGE = {
  title: 'Guard-100',
  pageId: 1,
  wikitext: '{{Organization Box\n| jname = ガード\n| rname = Gādo\n| first = '
    + '{{Qref|chap=10|One member is drawn.}}\n| affiliation = [[Hidden King]]\n}}',
};
const ROW: DatedOrganization = {
  page: 'Guard-100',
  names: [
    { text: 'Guard-20', since: 'manga-chapter:50', why: 'Named.' },
    { text: 'Guard-100', since: 'manga-chapter:90', why: 'Grown in number.' },
  ],
  kind: 'military_unit',
  under: { target: 'organization:crown', since: 'manga-chapter:60' },
};

describe('mapDatedOrganization', () => {
  it('opens at the first name, never at the first drawing', () => {
    const out = mapDatedOrganization(PAGE, ROW);
    expect(out?.entity.id).toBe('organization:guard-20');
    expect(out?.entity['properties']).toEqual({
      name: [
        {
          value_key: 'organization.guard-20.name.guard-20',
          name_type: 'alias',
          since: 'manga-chapter:50',
        },
        {
          value_key: 'organization.guard-20.name.common',
          name_type: 'common',
          since: 'manga-chapter:90',
        },
      ],
      organization_type: { value: 'military_unit' },
    });
  });

  it('takes the body it answers to from the table, not from the box', () => {
    expect(mapDatedOrganization(PAGE, ROW)?.entity['relations']).toEqual([
      {
        type: 'subordinate-to',
        target: 'organization:crown',
        qualifiers: { since: 'manga-chapter:60' },
      },
    ]);
  });

  it('keeps the Japanese name for the name of the page only', () => {
    const key = 'organization.guard-20.name.common';
    expect(mapDatedOrganization(PAGE, ROW)?.translations.ja).toEqual({ [key]: 'ガード' });
    const early = { ...ROW, names: ROW.names.slice(0, 1) };
    expect(mapDatedOrganization(PAGE, early)?.translations.ja).toBeUndefined();
  });

  it('reads the box of no type, which some groups have', () => {
    const wikitext = PAGE.wikitext.replace('Organization Box', 'Simple Box');
    expect(mapDatedOrganization({ ...PAGE, wikitext }, ROW)?.entity.id).toBe(
      'organization:guard-20',
    );
  });

  it('refuses a page with no organization box', () => {
    expect(mapDatedOrganization({ ...PAGE, wikitext: 'Prose.' }, ROW)).toBeNull();
  });
});

describe('organization-names.json', () => {
  it('follows its schema and names each page once', async () => {
    const path = join(import.meta.dir, '../../../data/import/organization-names.json');
    const { organizations } = OrganizationNames.parse(await Bun.file(path).json());
    const pages = organizations.map((row) => row.page);
    expect(new Set(pages).size).toBe(pages.length);
  });
});
