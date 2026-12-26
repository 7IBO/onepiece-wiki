/**
 * `check:review` (ADR-140): what blocks CI in the review files, and what
 * the corpus itself puts in the queue without blocking.
 */
import { DecisionFile } from '@onepiece-wiki/schemas';
import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import type { DataSource } from '../src/data-source.ts';
import type { LoadedEntity } from '../src/entity-loader.ts';
import type { ValidatedCatalogue } from '../src/meta-validator.ts';
import { UNIVERSES_DIR } from '../src/paths.ts';
import { findReviewCandidates } from '../src/review-candidates.ts';
import { checkReviewFiles, loadReviewFiles } from '../src/review-files.ts';

const root = join(UNIVERSES_DIR, 'test-universe');

/** A DataSource over an in-memory tree of absolute paths. */
function memory(files: Record<string, unknown>): DataSource {
  const paths = Object.keys(files);
  const under = (dir: string): string[] =>
    paths.filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1));
  return {
    listJsonFiles: async (dir) =>
      under(dir).filter((rest) => !rest.includes('/') && rest.endsWith('.json'))
        .map((rest) => `${dir}/${rest}`).sort(),
    listSubdirectories: async (dir) =>
      [
        ...new Set(
          under(dir).filter((rest) => rest.includes('/')).map((rest) => rest.split('/')[0] ?? ''),
        ),
      ]
        .sort(),
    readTextFile: async (path) => (path in files ? JSON.stringify(files[path]) : null),
  };
}

const sources = {
  sources: [
    {
      id: 'fandom-en',
      name: 'Fandom EN',
      url_prefixes: ['https://onepiece.fandom.com/wiki/'],
      licence: 'CC BY-SA 3.0',
      use: 'provenance',
    },
    {
      id: 'onepieceapi',
      name: 'onepieceapi.com',
      url_prefixes: ['https://www.onepieceapi.com/'],
      licence: 'none',
      use: 'comparison',
      derived_from: 'fandom-en',
    },
  ],
};

function entity(id: string, data: Record<string, unknown> = {}): [string, LoadedEntity] {
  const type = id.split(':')[0] ?? '';
  return [id, { id, type, path: `${id}.json`, data: { id, type, ...data } }];
}

const catalogue = {
  entityTypes: new Map(),
  propertyTypes: new Map([
    ['name', { id: 'name', value_type: 'i18n_key', romanizable: true }],
    ['bounty', { id: 'bounty', value_type: 'number' }],
    ['url', { id: 'url', value_type: 'string' }],
  ]),
  relationTypes: new Map([
    ['features', { id: 'features', marks_appearance: true }],
    ['member-of', { id: 'member-of', marks_appearance: false }],
  ]),
  vocabularies: new Map(),
  qualifierTypes: new Map([
    ['attested_by', {
      id: 'attested_by',
      external_attestation: true,
      entity_type_filter: ['reference'],
    }],
    ['believed_by', {
      id: 'believed_by',
      external_attestation: false,
      entity_type_filter: ['character'],
    }],
  ]),
  rules: new Map(),
  errors: [],
} as unknown as ValidatedCatalogue;

const entities = new Map<string, LoadedEntity>([
  entity('character:nami', {
    canonical_name_key: 'character.nami.name',
    properties: {
      name: [{ value_key: 'character.nami.name' }, { value_key: 'character.nami.name.viz' }],
      bounty: [{ value: 16000000, since: 'manga-chapter:432' }, {
        value: 1,
        since: 'manga-chapter:2',
      }],
      url: [{ value: 'https://www.themoviedb.org/person/1' }],
    },
    relations: [{
      type: 'member-of',
      target: 'crew:straw-hats',
      qualifiers: { since: 'manga-chapter:3' },
    }],
  }),
  entity('character:nami-2', { canonical_name_key: 'character.nami-2.name' }),
  entity('character:namie', { canonical_name_key: 'character.namie.name' }),
  entity('crew:straw-hats'),
  entity('manga-chapter:8', { relations: [{ type: 'features', target: 'character:nami' }] }),
  entity('manga-chapter:9', { relations: [{ type: 'features', target: 'character:nami' }] }),
  entity('reference:official', {
    properties: { url: [{ value: 'https://one-piece.com/log/character/' }] },
  }),
  entity('reference:copy', {
    properties: { url: [{ value: 'https://www.onepieceapi.com/characters/1' }] },
  }),
]);

const texts: Record<string, string> = {
  'character.nami.name': 'Nami',
  'character.nami.name.viz': 'Nami (VIZ)',
  'character.nami-2.name': 'NAMI',
  'character.namie.name': 'Namié',
};

describe('check:review, blocking', () => {
  it('refuses a misplaced file, an unknown id and a page of the wrong source', async () => {
    const { files, findings } = await loadReviewFiles(
      'test-universe',
      memory({
        [`${root}/external-sources.json`]: sources,
        [`${root}/decisions/character/nami.json`]: {
          entity: 'character:robin',
          decisions: [{
            verdict: 'distinct',
            other: 'character:nami-2',
            decided_on: '2026-12-26',
            reason: 'r',
          }],
        },
        [`${root}/decisions/character/nami-2.json`]: {
          entity: 'character:nami-2',
          decisions: [{
            verdict: 'reject',
            property: 'haki',
            value: 1,
            decided_on: '2026-12-26',
            reason: 'r',
          }],
        },
        [`${root}/review-queue/character/nami.json`]: {
          entity: 'character:nami',
          items: [{
            subject: { property: 'bounty' },
            level: 'flagged',
            kind: 'contradiction',
            evidence: [{
              source: 'fandom-en',
              url: 'https://www.onepieceapi.com/characters/7',
              read_at: '2026-12-26T06:17:00Z',
            }],
            created_at: '2026-12-26T06:20:00Z',
          }],
        },
      }),
    );
    expect(findings.map((f) => f.code)).toEqual(['REVIEW_FILE_MISPLACED']);
    const codes = checkReviewFiles(files, entities, catalogue).map((f) => f.code);
    expect(codes).toContain('REVIEW_UNKNOWN_PROPERTY');
    expect(codes).toContain('REVIEW_EVIDENCE_SOURCE');
  });

  it('refuses a cited page outside the list, or on a comparison source', async () => {
    const { files } = await loadReviewFiles(
      'test-universe',
      memory({ [`${root}/external-sources.json`]: sources }),
    );
    const findings = checkReviewFiles(files, entities, catalogue);
    const provenance = findings.filter((f) => f.code === 'PROVENANCE_NOT_ALLOWED');
    // The reference to one-piece.com is off this test's list; the one to
    // onepieceapi.com is a comparison source. Nami's own URL is not an
    // attestation, so it is not read.
    expect(provenance.map((f) => f.path)).toEqual([
      'reference:official.json',
      'reference:copy.json',
    ]);
    expect(provenance[1]?.message).toContain('comparison source');
  });

  it('refuses a malformed allow-list', async () => {
    const { findings } = await loadReviewFiles(
      'test-universe',
      memory({ [`${root}/external-sources.json`]: { sources: [{ id: 'x' }] } }),
    );
    expect(findings.map((f) => f.code)).toEqual(['REVIEW_FILE_INVALID']);
  });
});

describe('queue candidates, not blocking', () => {
  const none = new Map<string, DecisionFile>();

  it('finds duplicates, parenthesised names and values before the first appearance', () => {
    const found = findReviewCandidates(entities, catalogue, (k) => texts[k], none);
    expect(found.map((c) => `${c.kind} ${c.entity} ${c.since ?? c.proposed ?? ''}`.trim())).toEqual(
      [
        'merge character:nami character:nami-2',
        'name character:nami',
        'before_first_appearance character:nami manga-chapter:2',
        'before_first_appearance character:nami manga-chapter:3',
      ],
    );
  });

  it('stays silent on what a decision settled', () => {
    const settled = { decided_on: '2026-12-26', reason: 'r' };
    const decisions = new Map([[
      'character:nami',
      DecisionFile.parse({
        entity: 'character:nami',
        decisions: [
          { verdict: 'distinct', other: 'character:nami-2', ...settled },
          { verdict: 'keep', property: 'name', value: 'character.nami.name.viz', ...settled },
          { verdict: 'keep', property: 'bounty', value: 1, since: 'manga-chapter:2', ...settled },
        ],
      }),
    ]]);
    const found = findReviewCandidates(entities, catalogue, (k) => texts[k], decisions);
    expect(found.map((c) => c.kind)).toEqual(['before_first_appearance']);
  });
});
