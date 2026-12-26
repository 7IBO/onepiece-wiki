/**
 * Emit adapter (ADR-079): corpus file building + local staging with
 * translation merge and entity-conflict safety.
 */
import { DecisionFile } from '@onepiece-wiki/schemas';
import { describe, expect, it } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildEmitFiles, checkDecisionFiles, mergeEntity, stageToLocal } from '../src/emit.ts';

const output = {
  entity: {
    id: 'character:hyogoro',
    type: 'character',
    schema_version: 5,
    slug: 'hyogoro',
    properties: {},
    relations: [],
  },
  translations: { en: { 'character.hyogoro.name.common': 'Hyogoro' } },
};

describe('buildEmitFiles', () => {
  it('emits corpus-layout paths for entity + EN translations', () => {
    const files = buildEmitFiles(output);
    expect(files.map((f) => f.path)).toEqual([
      'data/universes/one-piece/entities/character/hyogoro.json',
      'data/universes/one-piece/translations/en/character/hyogoro.json',
    ]);
    expect(files[0]?.content.endsWith('\n')).toBe(true);
  });

  it('omits the translation file when there are no keys', () => {
    const files = buildEmitFiles({ ...output, translations: { en: {} } });
    expect(files).toHaveLength(1);
  });
});

describe('stageToLocal', () => {
  it('writes fresh files, merges translations (existing keys win), protects entities', async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'emit-'));
    const files = buildEmitFiles(output);

    const first = await stageToLocal(files, { repoRoot });
    expect(first.written).toHaveLength(2);
    expect(first.skipped).toHaveLength(0);

    // Human edits the translation…
    const translationPath = join(
      repoRoot,
      'data/universes/one-piece/translations/en/character/hyogoro.json',
    );
    await Bun.write(
      translationPath,
      `${
        JSON.stringify(
          {
            'character.hyogoro.name.common': 'Hyogoro (reviewed)',
            'character.hyogoro.epithet.flower': 'Hyougoro of the Flower',
          },
          null,
          2,
        )
      }\n`,
    );

    // …then a re-import stages again: entity skipped, translations merged.
    const second = await stageToLocal(files, { repoRoot });
    expect(second.skipped[0]?.path).toContain('entities/character/hyogoro.json');
    const merged = (await Bun.file(translationPath).json()) as Record<string, string>;
    expect(merged['character.hyogoro.name.common']).toBe('Hyogoro (reviewed)');
    expect(merged['character.hyogoro.epithet.flower']).toBe('Hyougoro of the Flower');

    // Explicit overwrite unlocks the entity write.
    const third = await stageToLocal(files, { repoRoot, overwrite: true });
    expect(third.written).toContain('data/universes/one-piece/entities/character/hyogoro.json');
  });
});

describe('mergeEntity — `--overwrite` folds, it does not replace (2026-08-27)', () => {
  // The chapter re-run gained ONE `part-of-volume` and destroyed two
  // `released_at`, two `part-of-arc`, one `part-of-volume` and one
  // `available-on`. Wholesale replacement is the wrong tool for the
  // one job the flag exists for: re-running after the mapper learned
  // to read MORE fields.
  const stored = {
    id: 'manga-chapter:1044',
    type: 'manga-chapter',
    slug: '1044',
    properties: {
      number: { value: 1044 },
      released_at: { value: '2022-03-07', territory: 'jp' },
    },
    relations: [{ type: 'part-of-arc', target: 'arc:wano' }],
  };

  it('keeps a property the mapper does not produce', () => {
    // An infobox has no release date for most chapters. That silence
    // is not a claim that the stored date is wrong.
    const merged = JSON.parse(mergeEntity(stored, {
      properties: { number: { value: 1044 } },
    }));
    expect(merged.properties.released_at).toEqual({ value: '2022-03-07', territory: 'jp' });
  });

  it('lets the mapper correct a property it DOES produce', () => {
    const merged = JSON.parse(mergeEntity(stored, {
      properties: { released_at: { value: '2022-03-08', territory: 'jp' } },
    }));
    expect(merged.properties.released_at.value).toBe('2022-03-08');
  });

  it('unions relations rather than replacing them', () => {
    // An arc edge and a volume edge are different facts about the
    // same chapter; neither is evidence against the other.
    const merged = JSON.parse(mergeEntity(stored, {
      relations: [{ type: 'part-of-volume', target: 'volume:103' }],
    }));
    expect(merged.relations).toEqual([
      { type: 'part-of-arc', target: 'arc:wano' },
      { type: 'part-of-volume', target: 'volume:103' },
    ]);
  });

  it('does not duplicate a relation the re-import repeats', () => {
    const merged = JSON.parse(mergeEntity(stored, {
      relations: [{ type: 'part-of-arc', target: 'arc:wano' }],
    }));
    expect(merged.relations).toHaveLength(1);
  });

  it('emits no `relations` key when there are none on either side', () => {
    const merged = JSON.parse(mergeEntity(
      { id: 'x', properties: { a: 1 } },
      { properties: { b: 2 } },
    ));
    expect(merged).not.toHaveProperty('relations');
    expect(merged.properties).toEqual({ a: 1, b: 2 });
  });
});

describe('a decision is never undone by an import (ADR-140)', () => {
  const settled = { decided_on: '2026-12-26', reason: 'read in the chapter' };
  const stored = {
    id: 'manga-chapter:1044',
    type: 'manga-chapter',
    slug: '1044',
    properties: { released_at: { value: '2022-03-07', territory: 'jp' } },
    relations: [{ type: 'part-of-arc', target: 'arc:wano' }],
  };

  it('keeps a kept value and never writes a rejected one', () => {
    const merged = JSON.parse(mergeEntity(
      stored,
      {
        properties: { released_at: { value: '2022-03-08', territory: 'jp' } },
        relations: [{ type: 'part-of-volume', target: 'volume:999' }],
      },
      DecisionFile.parse({
        entity: 'manga-chapter:1044',
        decisions: [
          { verdict: 'keep', property: 'released_at', value: '2022-03-07', ...settled },
          { verdict: 'reject', relation: 'part-of-volume', target: 'volume:999', ...settled },
        ],
      }).decisions,
    ));
    expect(merged.properties.released_at).toEqual({ value: '2022-03-07', territory: 'jp' });
    expect(merged.relations).toEqual([{ type: 'part-of-arc', target: 'arc:wano' }]);
  });

  it('reads the registry when it stages a file, and stops on a malformed one', async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'emit-decisions-'));
    const entityPath = 'data/universes/one-piece/entities/manga-chapter/1044.json';
    const decisionsPath = 'data/universes/one-piece/decisions/manga-chapter/1044.json';
    await Bun.write(join(repoRoot, entityPath), `${JSON.stringify(stored, null, 2)}\n`);
    await Bun.write(
      join(repoRoot, decisionsPath),
      JSON.stringify({
        entity: 'manga-chapter:1044',
        decisions: [{
          verdict: 'reject',
          property: 'released_at',
          value: '2022-03-08',
          ...settled,
        }],
      }),
    );
    const files = buildEmitFiles({
      entity: { ...stored, properties: { released_at: { value: '2022-03-08', territory: 'jp' } } },
      translations: { en: {} },
    });

    await stageToLocal(files, { repoRoot, overwrite: true });
    const written = (await Bun.file(join(repoRoot, entityPath)).json()) as typeof stored;
    expect(written.properties.released_at.value).toBe('2022-03-07');

    await Bun.write(
      join(repoRoot, decisionsPath),
      '{"entity":"manga-chapter:1044","decisions":[]}',
    );
    await expect(stageToLocal(files, { repoRoot, overwrite: true })).rejects.toThrow(
      'not a valid decisions file',
    );
  });

  it('checks every registry file before a run, naming a broken one', async () => {
    const repoRoot = mkdtempSync(join(tmpdir(), 'emit-decisions-'));
    const good = 'data/universes/one-piece/decisions/manga-chapter/1.json';
    const broken = 'data/universes/one-piece/decisions/manga-chapter/2.json';
    await Bun.write(
      join(repoRoot, good),
      JSON.stringify({
        entity: 'manga-chapter:1',
        decisions: [{ verdict: 'keep', property: 'released_at', value: '1997-07-22', ...settled }],
      }),
    );
    expect(await checkDecisionFiles(repoRoot)).toBe(1);
    await Bun.write(join(repoRoot, broken), '{ not json');
    await expect(checkDecisionFiles(repoRoot)).rejects.toThrow(`${broken} is not a valid`);
  });

  it('keeps the siblings of a kept entry', () => {
    const names = {
      id: 'character:anne',
      type: 'character',
      slug: 'anne',
      properties: {
        name: [
          { value_key: 'character.anne.name.anne', name_type: 'common' },
          { value_key: 'character.anne.name.ann', name_type: 'alias' },
        ],
      },
    };
    const merged = JSON.parse(mergeEntity(
      names,
      { properties: names.properties },
      DecisionFile.parse({
        entity: 'character:anne',
        decisions: [{
          verdict: 'keep',
          property: 'name',
          value: 'character.anne.name.ann',
          ...settled,
        }],
      }).decisions,
    ));
    expect(merged.properties.name).toEqual(names.properties.name);
  });
});
