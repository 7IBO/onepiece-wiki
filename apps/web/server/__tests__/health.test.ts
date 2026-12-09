import { describe, expect, test } from 'bun:test';
import { readHealth } from '../health.ts';

describe('readHealth', () => {
  test('ok when the corpus holds chapters', () => {
    const health = readHealth((type) => (type === 'manga-chapter' ? 1193 : 1178));
    expect(health).toMatchObject({ ok: true, chapters: 1193, episodes: 1178 });
  });

  test('not ok when there is no chapter or the database fails', () => {
    expect(readHealth(() => null).ok).toBe(false);
    expect(readHealth(() => {
      throw new Error('SQLite artifact not found');
    })).toMatchObject({ ok: false, chapters: null });
  });
});
