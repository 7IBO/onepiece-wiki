/**
 * What search engines read (THI-2477): the canonical address and the
 * description, built from the view model the page itself renders.
 */
import { describe, expect, it } from 'bun:test';
import type { EntityPageView, InfoboxRowView, TypeListView } from '../../api';
import {
  canonicalUrl,
  clipDescription,
  DESCRIPTION_MAX,
  entityDescription,
  homeDescription,
  sectionDescription,
  SITE_ORIGIN,
  typeListDescription,
} from '../seo';

const row = (label: string, display: string): InfoboxRowView => ({
  id: label.toLowerCase(),
  label,
  entry: {
    display,
    valueChip: null,
    since: null,
    until: null,
    epistemic: null,
    actualDisplay: null,
    event: null,
    qualifiers: [],
    autoImported: false,
  },
});

// Only the fields the description reads; the rest of the view model
// is irrelevant here and would be pages of fixture.
const luffy = {
  kind: 'entity',
  name: 'Monkey D. Luffy',
  typeLabel: 'Character',
  infobox: [row('Name', 'Monkey D. Luffy'), row('Epithet', 'Straw Hat'), row('Bounty', '3B Berry')],
  infoboxRelations: [{
    key: 'ate-fruit',
    label: 'Ate fruit',
    chips: [{ name: 'Gomu Gomu no Mi' }],
  }],
  firstAppearance: { name: 'Romance Dawn' },
} as unknown as EntityPageView;

describe('canonicalUrl', () => {
  it('puts every path on the production origin, without a trailing slash', () => {
    expect(canonicalUrl('/')).toBe(`${SITE_ORIGIN}/`);
    expect(canonicalUrl('/characters/')).toBe(`${SITE_ORIGIN}/characters`);
    expect(canonicalUrl('characters/monkey-d-luffy')).toBe(
      `${SITE_ORIGIN}/characters/monkey-d-luffy`,
    );
  });
});

describe('clipDescription', () => {
  it('leaves a short text alone and flattens its whitespace', () => {
    expect(clipDescription('  a\n b  ')).toBe('a b');
  });

  it('cuts a long text at a word, under the limit, with an ellipsis', () => {
    const clipped = clipDescription('word '.repeat(60));
    expect(clipped.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(clipped.endsWith('word…')).toBe(true);
  });
});

describe('entityDescription', () => {
  it('opens on the name and type, then the facts, without repeating the name', () => {
    expect(entityDescription(luffy, 'en')).toBe(
      'Monkey D. Luffy (Character, One Piece). Epithet: Straw Hat; Bounty: 3B Berry; '
        + 'Ate fruit: Gomu Gomu no Mi; First appearance: Romance Dawn.',
    );
  });

  it('follows French punctuation', () => {
    expect(entityDescription(luffy, 'fr')).toContain('Epithet : Straw Hat ; Bounty');
  });

  it('says nothing but the name of a page beyond the reader’s progress', () => {
    const gated = {
      kind: 'gated',
      name: 'Joy Boy',
      typeLabel: 'Character',
    } as unknown as EntityPageView;
    expect(entityDescription(gated, 'en')).toBe(
      'Joy Boy (Character, One Piece). Shown once your reading progress reaches it.',
    );
  });

  it('gives a sub-page its own description', () => {
    expect(sectionDescription(luffy, 'Connections', 'en').startsWith('Connections: Monkey D.'))
      .toBe(
        true,
      );
    expect(sectionDescription(luffy, null, 'en')).toBe(entityDescription(luffy, 'en'));
  });
});

describe('listing and home', () => {
  const list = {
    label: 'Character',
    items: Array.from({ length: 1234 }),
  } as unknown as TypeListView;

  it('counts the entries in the reader’s locale', () => {
    expect(typeListDescription(list, 'en')).toStartWith('Character: 1,234 One Piece entries');
    // The thousands separator is a narrow or a plain no-break space,
    // depending on the ICU data the runtime ships.
    expect(typeListDescription(list, 'fr')).toMatch(/^Character : 1\s234 entrées One Piece/);
  });

  it('stays under the limit in both languages', () => {
    for (const locale of ['en', 'fr'] as const) {
      expect(homeDescription(locale).length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(typeListDescription(list, locale).length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
  });
});
