/**
 * What `/api/health` answers, read from the build artifact so a probe
 * sees the database, not just a live process: `ok` is true when the
 * corpus opens and holds chapters. A probe reads `"ok":true`; a hung
 * function shows as a probe timeout instead (/docs/MONITORING.md).
 */
import { maxOrdinal } from './db.ts';

export type Health = {
  readonly ok: boolean;
  readonly chapters: number | null;
  readonly episodes: number | null;
  readonly ms: number;
};

export function readHealth(read: (type: string) => number | null = maxOrdinal): Health {
  const start = performance.now();
  try {
    const chapters = read('manga-chapter');
    const episodes = read('anime-episode');
    return { ok: chapters !== null, chapters, episodes, ms: Math.round(performance.now() - start) };
  } catch {
    return { ok: false, chapters: null, episodes: null, ms: Math.round(performance.now() - start) };
  }
}
