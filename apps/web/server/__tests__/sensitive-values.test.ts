/**
 * A value the schema marks `spoiler_sensitive` (a status, a bounty) that
 * nothing places in the story waits like a page nothing dates; any other
 * value shows as before (WEB_APP.md, spoiler gating, rule 5). Skipped
 * without `/dist/onepiece.db`.
 */
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EntityRow } from '../db.ts';
import type { UnpositionedCursor } from '../progress.ts';
import type { EntityPageView, ProgressCursor } from '../views.ts';

const DB_PATH = resolve(import.meta.dirname, '..', '..', '..', '..', 'dist', 'onepiece.db');
const hasArtifact = existsSync(DB_PATH);

const cursor = (manga: number | null = null, anime: number | null = null): ProgressCursor => ({
  manga,
  anime,
});

const endOfBase = async (): Promise<ProgressCursor> => {
  const { maxOrdinal } = await import('../db.ts');
  return cursor(maxOrdinal('manga-chapter'), maxOrdinal('anime-episode'));
};

const boxOf = async (
  type: string,
  slug: string,
  at: ProgressCursor,
): Promise<ReadonlyMap<string, string>> => {
  const { buildEntityView } = await import('../views.ts');
  const view: EntityPageView | null = await buildEntityView(type, slug, 'en', at, null);
  if (view?.kind !== 'entity') throw new Error(`${type}/${slug} is not open`);
  return new Map(view.infobox.map((row) => [row.id, row.entry.display]));
};

describe.skipIf(!hasArtifact)('a spoiler-sensitive value nothing places', () => {
  // Devil Dias's bounty carries no date in the base; his birthday neither,
  // but a birthday tells nothing of the story.
  test('waits until the end of the base, while other undated values show', async () => {
    const mid = await boxOf('characters', 'devil-dias-devil', cursor(1100, 1100));
    expect(mid.has('bounty')).toBe(false);
    expect(mid.get('birthday')).toBe('09-18');
    expect((await boxOf('characters', 'devil-dias-devil', await endOfBase())).get('bounty')).toBe(
      '฿60M',
    );
    expect((await boxOf('characters', 'devil-dias-devil', cursor())).get('bounty')).toBe('฿60M');
  });

  test('stays held on a page drawn for a reader who gave no position', async () => {
    const drawn: UnpositionedCursor = { manga: 1100, anime: 1100, unpositioned: true };
    expect((await boxOf('characters', 'devil-dias-devil', drawn)).has('bounty')).toBe(false);
  });

  test('stays held for a reader at the end of the manga alone', async () => {
    const { maxOrdinal } = await import('../db.ts');
    const mangaOnly = cursor(maxOrdinal('manga-chapter'), null);
    expect((await boxOf('characters', 'devil-dias-devil', mangaOnly)).has('bounty')).toBe(false);
  });

  // The total sums the bounties the reader may see: three come from
  // databook cards (Daifuku's, Oven's and Montd'Or's).
  test('leaves a crew total bounty', async () => {
    const mid = await boxOf('crews', 'big-mom-pirates', cursor(1100, 1100));
    const end = await boxOf('crews', 'big-mom-pirates', await endOfBase());
    expect(mid.get('derived:total_bounty')).toBe('฿9.4B');
    expect(end.get('derived:total_bounty')).toBe('฿10.1B');
  });

  // Black Maria's bounty comes from a databook card, which no chapter places.
  test('dated by a source nothing places, waits the same', async () => {
    expect((await boxOf('characters', 'black-maria', cursor(1100, 1100))).has('bounty')).toBe(
      false,
    );
    expect((await boxOf('characters', 'black-maria', await endOfBase())).get('bounty'))
      .toBe('฿480M');
  });

  // An SBS is printed with its volume, after the volume's last chapter.
  test('dated by an SBS, opens once its volume is out', async () => {
    const { isSensitiveValueOpen } = await import('../entry.ts');
    expect(isSensitiveValueOpen('sbs:volume-112', cursor(1143))).toBe(false);
    expect(isSensitiveValueOpen('sbs:volume-112', cursor(1144))).toBe(true);
    expect(isSensitiveValueOpen('manga-chapter:50', cursor(60))).toBe(true);
    expect(isSensitiveValueOpen('manga-chapter:50', cursor(40))).toBe(false);
  });
});

describe.skipIf(!hasArtifact)('the raw reads of a value', () => {
  const row: EntityRow = {
    id: 'character:synthetic',
    type: 'character',
    slug: 'synthetic',
    canonical_name_key: null,
    first_appearance_source: 'manga-chapter:1',
    data: {
      properties: {
        status: { value: 'deceased' },
        birthday: { value: '01-01' },
        bounty: [{ value: 1 }, { since: 'manga-chapter:50', value: 2 }],
      },
    },
  };

  // The lists' tags and facets and a crew's total bounty read these.
  test('gate a sensitive property and leave the others', async () => {
    const { getCatalogue } = await import('../catalogue.ts');
    const { lastRawValue, latestRawValue } = await import('../values.ts');
    const cat = await getCatalogue();
    expect(latestRawValue(row, 'status', cat, cursor(10))).toBeNull();
    expect(latestRawValue(row, 'status', cat, cursor())).toBe('deceased');
    expect(latestRawValue(row, 'status', cat, await endOfBase())).toBe('deceased');
    expect(latestRawValue(row, 'birthday', cat, cursor(10))).toBe('01-01');
    expect(latestRawValue(row, 'bounty', cat, cursor(40))).toBeNull();
    expect(latestRawValue(row, 'bounty', cat, cursor(60))).toBe(2);
    expect(lastRawValue(row, 'status')).toBe('deceased');
  });
});
