/**
 * What search engines read: the canonical address and the
 * description, built from the view model the page itself renders.
 */
import { describe, expect, it } from 'bun:test';
import type { EntityPageView, InfoboxRowView, TypeListView } from '../../../server/views';
import {
  canonicalUrl,
  clipDescription,
  DESCRIPTION_MAX,
  entityDescription,
  homeDescription,
  pageMetadata,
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
    reviewStatus: 'reviewed',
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
  it('names the entity and its type, and no fact of the corpus', () => {
    const text = entityDescription(luffy, 'en');
    expect(text).toBe(
      'Monkey D. Luffy (Character, One Piece): facts, connections and appearances, '
        + 'shown only up to the chapter or episode you have reached.',
    );
    for (const fact of ['Straw Hat', '3B Berry', 'Gomu Gomu no Mi', 'Romance Dawn']) {
      expect(text).not.toContain(fact);
    }
  });

  it('follows French punctuation', () => {
    expect(entityDescription(luffy, 'fr')).toStartWith(
      'Monkey D. Luffy (Character, One Piece) : faits',
    );
  });

  it('says nothing but the name of a page beyond the reader’s progress', () => {
    const gated = {
      kind: 'gated',
      name: 'Joy Boy',
      typeLabel: 'Character',
    } as unknown as EntityPageView;
    expect(entityDescription(gated, 'en')).toBe(
      'Joy Boy (Character, One Piece): shown once your progress reaches this page.',
    );
  });

  it('gives a sub-page its own description', () => {
    expect(sectionDescription(luffy, 'Connections', 'en')).toStartWith('Connections: Monkey D.');
    expect(sectionDescription(luffy, null, 'en')).toBe(entityDescription(luffy, 'en'));
  });
});

describe('pageMetadata', () => {
  const seo = { description: 'd', canonical: `${SITE_ORIGIN}/x` };

  it('keeps a page not yet opened out of the index, links still followed', () => {
    expect(pageMetadata('t', { ...seo, indexable: false }).robots).toEqual({
      index: false,
      follow: true,
    });
    expect(pageMetadata('t', { ...seo, indexable: true }).robots).toBeUndefined();
  });

  it('names the canonical address', () => {
    expect(pageMetadata('t', { ...seo, indexable: true }).alternates?.canonical).toBe(
      seo.canonical,
    );
  });
});

describe('listing and home', () => {
  const list = {
    label: 'Character',
    items: Array.from({ length: 1234 }),
  } as unknown as TypeListView;

  it('counts the entries in the reader’s locale', () => {
    expect(typeListDescription(list, 'en')).toStartWith('One Piece Character: 1,234 pages');
    // The thousands separator is a narrow or a plain no-break space,
    // depending on the ICU data the runtime ships.
    expect(typeListDescription(list, 'fr')).toMatch(/^Character de One Piece : 1\s234 fiches/);
  });

  it('stays under the limit in both languages', () => {
    for (const locale of ['en', 'fr'] as const) {
      expect(homeDescription(locale).length).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(typeListDescription(list, locale).length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
  });
});
