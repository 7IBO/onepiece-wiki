import { describe, expect, it } from 'bun:test';
import { type DatedLocation, mapDatedLocation } from '../src/fandom/dated-location.ts';

const page = (region: string): Parameters<typeof mapDatedLocation>[0] => ({
  title: 'Salt Tower',
  pageId: 1,
  wikitext: `{{Island Box\n| jname = 塩\n| rname = ''Shio''\n| region = [[${region}]]\n`
    + '| first = {{Qref|chap=10|It is drawn.}}\n}}',
});
const ROW: DatedLocation = {
  page: 'Salt Tower',
  since: 'manga-chapter:90',
  why: 'Named.',
  kind: 'building',
  within: 'location:salt-island',
};

describe('mapDatedLocation', () => {
  it('opens where the table says it is named, not at the first drawing', () => {
    const out = mapDatedLocation(page('New World'), ROW);
    expect(out?.entity.id).toBe('location:salt-tower');
    expect(out?.entity['properties']).toEqual({
      name: [{ value_key: 'location.salt-tower.name', since: 'manga-chapter:90' }],
      location_subtype: { value: 'building' },
      region: { value: 'new_world' },
    });
    expect(out?.entity['relations']).toEqual([
      { type: 'part-of-location', target: 'location:salt-island' },
    ]);
    expect(out?.translations.ja).toEqual({ 'location.salt-tower.name': '塩' });
  });

  it('gives no Japanese name when the box says N/A', () => {
    const { wikitext, ...rest } = page('New World');
    const out = mapDatedLocation({ ...rest, wikitext: wikitext.replace('塩', 'N/A') }, ROW);
    expect(out?.translations).not.toHaveProperty('ja');
  });

  it('gives no sea when the box names another place', () => {
    const out = mapDatedLocation(page('Salt Island'), ROW);
    expect(out?.entity['properties']).not.toHaveProperty('region');
  });

  it('refuses a page without a location box', () => {
    expect(mapDatedLocation({ title: 'X', pageId: 2, wikitext: 'text' }, ROW)).toBeNull();
  });
});
