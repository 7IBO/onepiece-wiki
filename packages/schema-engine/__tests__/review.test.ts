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
    // a string is the file's raw text, so a test can hold broken JSON
    readTextFile: async (path) => {
      if (!(path in files)) return null;
      const content = files[path];
      return typeof content === 'string' ? content : JSON.stringify(content);
    },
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
  entity('manga-chapter:432'),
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

  it('refuses an id that names nothing, and a decision that matches nothing', async () => {
    const settled = { decided_on: '2026-12-26', reason: 'r' };
    const { files, findings } = await loadReviewFiles(
      'test-universe',
      memory({
        [`${root}/external-sources.json`]: sources,
        [`${root}/decisions/character/robin.json`]: {
          entity: 'character:robin',
          decisions: [{ verdict: 'distinct', other: 'character:nami', ...settled }],
        },
        [`${root}/decisions/character/nami.json`]: {
          entity: 'character:nami',
          decisions: [
            {
              verdict: 'keep',
              property: 'bounty',
              value: 16000000,
              since: 'manga-chapter:432',
              ...settled,
            },
            { verdict: 'keep', property: 'bounty', value: '16000000', ...settled },
            {
              verdict: 'reject',
              property: 'bounty',
              value: 2,
              since: 'manga-chapter:99999',
              ...settled,
            },
            { verdict: 'keep', relation: 'member-of', target: 'crew:straw-hats', ...settled },
            { verdict: 'distinct', other: 'character:nami', ...settled },
          ],
        },
        [`${root}/review-queue/character/nami.json`]: {
          entity: 'character:nami',
          items: [{
            subject: { entity: true },
            level: 'proposed',
            kind: 'merge',
            proposed: 'character:nobody',
            evidence: [],
            created_at: '2026-12-26T06:20:00Z',
          }],
        },
        [`${root}/review-queue/character/namie.json`]: '{ not json',
      }),
    );
    expect(findings.map((f) => f.code)).toEqual(['REVIEW_FILE_UNREADABLE']);
    const found = checkReviewFiles(files, entities, catalogue).map((f) =>
      `${f.code} ${f.path.startsWith(root) ? f.path.slice(root.length + 1) : f.path} ${f.message}`
    );
    expect(found).toEqual([
      'REVIEW_VALUE_INVALID decisions/character/nami.json keep value "16000000" is not a value of bounty',
      'REVIEW_DECISION_UNMATCHED decisions/character/nami.json keep on bounty matches nothing the entity holds',
      'REVIEW_UNKNOWN_ENTITY decisions/character/nami.json no entity "manga-chapter:99999"',
      'REVIEW_DECISION_UNMATCHED decisions/character/nami.json "character:nami" is declared distinct from itself',
      'REVIEW_UNKNOWN_ENTITY decisions/character/robin.json no entity "character:robin"',
      'REVIEW_UNKNOWN_ENTITY review-queue/character/nami.json no entity "character:nobody"',
      'PROVENANCE_NOT_ALLOWED reference:official.json https://one-piece.com/log/character/ is on no source of external-sources.json',
      'PROVENANCE_NOT_ALLOWED reference:copy.json https://www.onepieceapi.com/characters/1 belongs to "onepieceapi", a comparison source: nothing of it is kept',
    ]);
  });

  it('keeps nothing of a comparison source but its page', async () => {
    const at = { read_at: '2026-12-26T06:17:00Z' };
    const fandom = { source: 'fandom-en', url: 'https://onepiece.fandom.com/wiki/Nami', ...at };
    const copy = { source: 'onepieceapi', url: 'https://www.onepieceapi.com/characters/7', ...at };
    const queueItem = (
      subject: object,
      proposed: number | undefined,
      evidence: object[],
    ): object => ({
      subject,
      level: 'flagged',
      kind: 'contradiction',
      ...(proposed === undefined ? {} : { proposed }),
      evidence,
      created_at: '2026-12-26T06:20:00Z',
    });
    const { files } = await loadReviewFiles(
      'test-universe',
      memory({
        [`${root}/external-sources.json`]: sources,
        [`${root}/review-queue/character/nami.json`]: {
          entity: 'character:nami',
          items: [
            queueItem({ property: 'bounty' }, 66000000, [{ ...fandom, says: 66000000 }, copy]),
            queueItem({ property: 'name' }, undefined, [{ ...copy, says: 'character.nami.name' }]),
            queueItem({ relation: 'member-of', target: 'crew:straw-hats' }, 1, [copy]),
          ],
        },
      }),
    );
    // Given its universe, the check reads only that universe's references:
    // this test's two references sit outside it, so they are not reported.
    const found = checkReviewFiles(files, entities, catalogue, 'test-universe')
      .map((f) => `${f.code} ${f.message}`);
    expect(found).toEqual([
      'REVIEW_COMPARISON_CONTENT evidence of "onepieceapi" carries what it says: keep the page alone',
      'REVIEW_COMPARISON_CONTENT a contradiction item proposes a value no provenance source states',
    ]);
  });

  it('refuses a value of the wrong type, a conflict and a file out of place', async () => {
    const settled = { decided_on: '2026-12-26', reason: 'r' };
    const at = { read_at: '2026-12-26T06:17:00Z', created_at: '2026-12-26T06:20:00Z' };
    const { files, findings } = await loadReviewFiles(
      'test-universe',
      memory({
        [`${root}/external-sources.json`]: sources,
        [`${root}/decisions/nami.json`]: { entity: 'character:nami', decisions: [] },
        [`${root}/decisions/character/old/nami.json`]: { entity: 'character:nami', decisions: [] },
        [`${root}/decisions/character/nami.json`]: {
          entity: 'character:nami',
          decisions: [
            { verdict: 'reject', property: 'bounty', value: '3000000000', ...settled },
            { verdict: 'reject', property: 'name', value: 'Straw Hat Luffy', ...settled },
            { verdict: 'keep', relation: 'member-of', target: 'crew:straw-hats', ...settled },
            { verdict: 'reject', relation: 'member-of', target: 'crew:straw-hats', ...settled },
          ],
        },
        [`${root}/review-queue/character/nami.json`]: {
          entity: 'character:nami',
          items: [
            {
              subject: { property: 'bounty' },
              level: 'flagged',
              kind: 'recent_spoiler',
              proposed: 3000000000,
              since: 'manga-chapter:1200',
              evidence: [{
                source: 'fandom-en',
                url: 'https://onepiece.fandom.com/wiki/Nami',
                says: 'Her bounty rose to three billion.',
                read_at: at.read_at,
              }],
              created_at: at.created_at,
            },
            {
              subject: { property: 'name' },
              level: 'proposed',
              kind: 'name',
              proposed: 'character.nami.name',
              evidence: [],
              created_at: at.created_at,
            },
          ],
        },
      }),
    );
    expect(findings.map((f) => `${f.code} ${f.path.slice(root.length + 1)}`)).toEqual([
      'REVIEW_FILE_MISPLACED decisions/nami.json',
      'REVIEW_FILE_MISPLACED decisions/character/old',
    ]);
    // The spoiler's chapter is not in the corpus yet, and an item drawn
    // from the corpus itself may propose a value with no evidence.
    expect(checkReviewFiles(files, entities, catalogue, 'test-universe').map((f) => f.message))
      .toEqual([
        'reject value "3000000000" is not a value of bounty',
        'reject value "Straw Hat Luffy" is not a value of name',
        'member-of crew:straw-hats is both kept and rejected',
        'evidence says "Her bounty rose to three billion." is not a value of bounty',
      ]);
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
