/** The corpus on disk, as the sync plan reads it. */
import type { DecidableEntity } from '@onepiece-wiki/schemas';
import { join } from 'node:path';
import type { LoadedEntity } from '../../../schema-engine/src/entity-loader.ts';
import type { ReviewFiles } from '../../../schema-engine/src/review-files.ts';
import { unitOf } from './classify.ts';
import { SOURCE_LOCALES, type SourceLocale, type Texts } from './facts.ts';
import type { SyncCorpus } from './plan.ts';
import type { SyncRules } from './rules.ts';

function releasedAt(entity: LoadedEntity): string | null {
  const properties = entity.data['properties'] as Record<string, unknown> | undefined;
  const date = (properties?.['released_at'] as { value?: unknown; } | undefined)?.value;
  return typeof date === 'string' ? date : null;
}

export function corpusOnDisk(
  universeDir: string,
  entities: ReadonlyMap<string, LoadedEntity>,
  decisions: ReviewFiles['decisions'],
  rules: SyncRules,
): SyncCorpus {
  const latest = new Map<string, number>();
  const numbered = new Set<string>(rules.numbered.map((r) => r.entity_type));
  for (const id of entities.keys()) {
    const unit = unitOf(id);
    if (unit === null || !numbered.has(unit[0])) continue;
    latest.set(unit[0], Math.max(latest.get(unit[0]) ?? 0, unit[1]));
  }
  return {
    entity: (id) => entities.get(id)?.data as DecidableEntity | undefined,
    decisions: (id) => decisions.get(id)?.decisions ?? [],
    units: {
      releasedAt: (id) => {
        const entity = entities.get(id);
        return entity === undefined ? undefined : releasedAt(entity);
      },
      latest: (type) => latest.get(type) ?? null,
    },
    texts: async (id) => {
      const [type, slug] = id.split(':');
      const bundles = new Map<SourceLocale, Readonly<Record<string, string>>>();
      for (const locale of SOURCE_LOCALES) {
        const file = Bun.file(join(universeDir, 'translations', locale, `${type}`, `${slug}.json`));
        // eslint-disable-next-line no-await-in-loop
        if (await file.exists()) bundles.set(locale, await file.json());
      }
      return (key) => {
        const texts: Partial<Record<SourceLocale, string>> = {};
        for (const [locale, bundle] of bundles) {
          const text = bundle[key];
          if (text !== undefined) texts[locale] = text;
        }
        return texts as Texts;
      };
    },
  };
}

/** Entities as their files hold them. The loaded ones went through the
 *  schemas, which reorder keys and drop fields they do not know. */
export async function entityFiles(
  entities: ReadonlyMap<string, LoadedEntity>,
  ids: readonly string[],
): Promise<ReadonlyMap<string, DecidableEntity>> {
  const files = new Map<string, DecidableEntity>();
  for (const id of new Set(ids)) {
    const path = entities.get(id)?.path;
    // eslint-disable-next-line no-await-in-loop
    if (path !== undefined) files.set(id, await Bun.file(path).json());
  }
  return files;
}
