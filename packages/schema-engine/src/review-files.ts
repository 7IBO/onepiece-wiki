/**
 * The contributor-workflow files of each universe (ADR-140): the
 * allow-list of external sources, the decisions registry and the review
 * queue. Loaded and checked by `bun run check:review`; every finding
 * here blocks CI, because a malformed file or a source outside the list
 * would reach `main` unnoticed otherwise.
 */
import {
  type Decision,
  type DecisionFile,
  DecisionFile as DecisionFileSchema,
  entryIsKept,
  type ExternalSource,
  ExternalSourcesFile,
  type QueueFile,
  QueueFile as QueueFileSchema,
  type QueueItem,
  type ReviewSubject,
  sourceOfUrl,
  SPOILER_QUEUE_KINDS,
} from '@onepiece-wiki/schemas';
import { join } from 'node:path';
import type { z } from 'zod';
import { type DataSource, fsDataSource } from './data-source.ts';
import type { LoadedEntity } from './entity-loader.ts';
import { I18nKeyString, valueSchemaFor } from './entity-schema.ts';
import type { ValidatedCatalogue } from './meta-validator.ts';
import { UNIVERSES_DIR } from './paths.ts';

export type ReviewFinding = {
  readonly code:
    | 'REVIEW_FILE_UNREADABLE'
    | 'REVIEW_FILE_INVALID'
    | 'REVIEW_FILE_MISPLACED'
    | 'REVIEW_UNKNOWN_ENTITY'
    | 'REVIEW_UNKNOWN_PROPERTY'
    | 'REVIEW_UNKNOWN_RELATION'
    | 'REVIEW_EVIDENCE_SOURCE'
    | 'REVIEW_COMPARISON_CONTENT'
    | 'REVIEW_DECISION_UNMATCHED'
    | 'REVIEW_DECISION_CONFLICT'
    | 'REVIEW_VALUE_INVALID'
    | 'PROVENANCE_NOT_ALLOWED';
  readonly path: string;
  readonly message: string;
};

export type ReviewFiles = {
  readonly sources: readonly ExternalSource[];
  readonly decisions: ReadonlyMap<string, DecisionFile & { readonly path: string; }>;
  readonly queue: ReadonlyMap<string, QueueFile & { readonly path: string; }>;
};

export const EXTERNAL_SOURCES_FILE = 'external-sources.json';
export const DECISIONS_DIR = 'decisions';
export const REVIEW_QUEUE_DIR = 'review-queue';

function issues(error: z.ZodError): string {
  return error.errors.map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; ');
}

async function readJson(
  source: DataSource,
  path: string,
  findings: ReviewFinding[],
): Promise<unknown> {
  try {
    const text = await source.readTextFile(path);
    return text === null ? undefined : JSON.parse(text) as unknown;
  } catch (error) {
    findings.push({
      code: 'REVIEW_FILE_UNREADABLE',
      path,
      message: error instanceof Error ? error.message : String(error),
    });
    return undefined;
  }
}

/** Every `<dir>/<type>/<slug>.json` file, parsed, keyed by entity id. */
async function loadPerEntity<T extends { readonly entity: string; }>(
  source: DataSource,
  dir: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  findings: ReviewFinding[],
): Promise<Map<string, T & { readonly path: string; }>> {
  const result = new Map<string, T & { readonly path: string; }>();
  // A file anywhere else would protect nothing, and say nothing.
  const misplaced = (path: string): void => {
    findings.push({ code: 'REVIEW_FILE_MISPLACED', path, message: 'not at <type>/<slug>.json' });
  };
  for (const path of await source.listJsonFiles(dir)) misplaced(path);
  for (const type of await source.listSubdirectories(dir)) {
    for (const nested of await source.listSubdirectories(join(dir, type))) {
      misplaced(join(dir, type, nested));
    }
    for (const path of await source.listJsonFiles(join(dir, type))) {
      const raw = await readJson(source, path, findings);
      if (raw === undefined) continue;
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        findings.push({ code: 'REVIEW_FILE_INVALID', path, message: issues(parsed.error) });
        continue;
      }
      const slug = path.slice(path.lastIndexOf('/') + 1, -'.json'.length);
      if (parsed.data.entity !== `${type}:${slug}`) {
        findings.push({
          code: 'REVIEW_FILE_MISPLACED',
          path,
          message: `holds "${parsed.data.entity}", expected "${type}:${slug}"`,
        });
        continue;
      }
      result.set(parsed.data.entity, { ...parsed.data, path });
    }
  }
  return result;
}

/** Loads one universe's review files. A universe without them has none. */
export async function loadReviewFiles(
  universe: string,
  source: DataSource = fsDataSource,
): Promise<{ readonly files: ReviewFiles; readonly findings: readonly ReviewFinding[]; }> {
  const root = join(UNIVERSES_DIR, universe);
  const findings: ReviewFinding[] = [];
  const sourcesPath = join(root, EXTERNAL_SOURCES_FILE);
  const rawSources = await readJson(source, sourcesPath, findings);
  let sources: readonly ExternalSource[] = [];
  if (rawSources !== undefined) {
    const parsed = ExternalSourcesFile.safeParse(rawSources);
    if (parsed.success) sources = parsed.data.sources;
    else {findings.push({
        code: 'REVIEW_FILE_INVALID',
        path: sourcesPath,
        message: issues(parsed.error),
      });}
  }
  const decisions = await loadPerEntity(
    source,
    join(root, DECISIONS_DIR),
    DecisionFileSchema,
    findings,
  );
  const queue = await loadPerEntity(
    source,
    join(root, REVIEW_QUEUE_DIR),
    QueueFileSchema,
    findings,
  );
  return { files: { sources, decisions, queue }, findings };
}

type Context = {
  readonly entities: ReadonlyMap<string, LoadedEntity>;
  readonly catalogue: ValidatedCatalogue;
  readonly findings: ReviewFinding[];
};

function checkEntity(ctx: Context, path: string, id: string): void {
  if (!ctx.entities.has(id)) {
    ctx.findings.push({ code: 'REVIEW_UNKNOWN_ENTITY', path, message: `no entity "${id}"` });
  }
}

function checkProperty(ctx: Context, path: string, property: string): void {
  if (!ctx.catalogue.propertyTypes.has(property)) {
    ctx.findings.push({
      code: 'REVIEW_UNKNOWN_PROPERTY',
      path,
      message: `no property type "${property}"`,
    });
  }
}

function checkSubject(ctx: Context, path: string, subject: ReviewSubject): void {
  if ('property' in subject) checkProperty(ctx, path, subject.property);
  if ('relation' in subject) {
    if (!ctx.catalogue.relationTypes.has(subject.relation)) {
      ctx.findings.push({
        code: 'REVIEW_UNKNOWN_RELATION',
        path,
        message: `no relation type "${subject.relation}"`,
      });
    }
    checkEntity(ctx, path, subject.target);
  }
}

/** Entity types an `external_attestation` qualifier points at: their
 *  URLs are what a value rests on. */
function attestationTypes(catalogue: ValidatedCatalogue): ReadonlySet<string> {
  const types = new Set<string>();
  for (const qualifier of catalogue.qualifierTypes.values()) {
    if (!qualifier.external_attestation) continue;
    for (const type of qualifier.entity_type_filter ?? []) types.add(type);
  }
  return types;
}

function urlsIn(value: unknown, out: string[]): void {
  if (typeof value === 'string') {
    if (/^https?:\/\//.test(value)) out.push(value);
  } else if (Array.isArray(value)) {
    for (const v of value) urlsIn(v, out);
  } else if (value !== null && typeof value === 'object') {
    for (const v of Object.values(value)) urlsIn(v, out);
  }
}

function checkProvenance(
  ctx: Context,
  sources: readonly ExternalSource[],
  universe: string | undefined,
): void {
  const types = attestationTypes(ctx.catalogue);
  for (const entity of ctx.entities.values()) {
    if (!types.has(entity.type)) continue;
    if (universe !== undefined && !entity.path.includes(`/universes/${universe}/`)) continue;
    const urls: string[] = [];
    urlsIn(entity.data['properties'], urls);
    for (const url of urls) {
      const listed = sourceOfUrl(url, sources);
      if (listed?.use === 'provenance') continue;
      ctx.findings.push({
        code: 'PROVENANCE_NOT_ALLOWED',
        path: entity.path,
        message: listed === undefined
          ? `${url} is on no source of ${EXTERNAL_SOURCES_FILE}`
          : `${url} belongs to "${listed.id}", a comparison source: nothing of it is kept`,
      });
    }
  }
}

/** A `keep` names what the entity holds: one that matches nothing (a
 *  typo, a number written as text) would protect nothing. */
function keptIsStored(entity: LoadedEntity | undefined, d: Decision): boolean {
  if (entity === undefined || d.verdict !== 'keep') return true;
  if ('relation' in d) {
    const relations = (entity.data['relations'] ?? []) as readonly {
      type: string;
      target: string;
    }[];
    return relations.some((r) => r.type === d.relation && r.target === d.target);
  }
  if (!('property' in d)) return true;
  const value = (entity.data['properties'] as Record<string, unknown> | undefined)?.[d.property];
  const entries = (Array.isArray(value) ? value : value === undefined ? [] : [value]).map((v) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? v as Record<string, unknown>
      : { value: v }
  );
  return entries.some((entry) => entryIsKept(d.property, entry, [d]));
}

/** What a value of `property` must be: its key when translated. */
function valueSchema(ctx: Context, property: string): z.ZodTypeAny | undefined {
  const type = ctx.catalogue.propertyTypes.get(property);
  if (type === undefined) return undefined;
  if (type.localizable) return I18nKeyString;
  return valueSchemaFor(type.value_type, type.value_constraints, ctx.catalogue.vocabularies);
}

/** A value written for `property` has its type: a number written as
 *  text, or a displayed name instead of its key, would match nothing. */
function checkValue(
  ctx: Context,
  path: string,
  property: string,
  value: unknown,
  what: string,
): void {
  if (value === undefined) return;
  const schema = valueSchema(ctx, property);
  if (schema === undefined || schema.safeParse(value).success) return;
  ctx.findings.push({
    code: 'REVIEW_VALUE_INVALID',
    path,
    message: `${what} ${JSON.stringify(value)} is not a value of ${property}`,
  });
}

/** The same entry, or the same link, kept and rejected at once. */
function checkConflicts(ctx: Context, file: DecisionFile & { readonly path: string; }): void {
  const subject = (d: Decision): string | undefined => {
    if ('property' in d) return `${d.property} ${JSON.stringify(d.value)} ${d.since ?? ''}`;
    if ('relation' in d) return `${d.relation} ${d.target}`;
    return undefined;
  };
  const verdicts = new Map<string, Set<string>>();
  for (const d of file.decisions) {
    const key = subject(d);
    if (key === undefined) continue;
    const seen = verdicts.get(key) ?? new Set<string>();
    seen.add(d.verdict);
    verdicts.set(key, seen);
  }
  for (const [key, seen] of verdicts) {
    if (seen.size < 2) continue;
    ctx.findings.push({
      code: 'REVIEW_DECISION_CONFLICT',
      path: file.path,
      message: `${key.trim()} is both kept and rejected`,
    });
  }
}

function checkDecision(
  ctx: Context,
  file: DecisionFile & { readonly path: string; },
  d: Decision,
): void {
  if ('property' in d) {
    checkProperty(ctx, file.path, d.property);
    checkValue(ctx, file.path, d.property, d.value, `${d.verdict} value`);
  }
  if ('relation' in d) checkSubject(ctx, file.path, { relation: d.relation, target: d.target });
  if ('since' in d && d.since !== undefined) checkEntity(ctx, file.path, d.since);
  if ('other' in d) {
    checkEntity(ctx, file.path, d.other);
    if (d.other === file.entity) {
      ctx.findings.push({
        code: 'REVIEW_DECISION_UNMATCHED',
        path: file.path,
        message: `"${file.entity}" is declared distinct from itself`,
      });
    }
  }
  if (!keptIsStored(ctx.entities.get(file.entity), d)) {
    ctx.findings.push({
      code: 'REVIEW_DECISION_UNMATCHED',
      path: file.path,
      message: `keep on ${'property' in d ? d.property : 'relation' in d ? d.relation : ''}`
        + ' matches nothing the entity holds',
    });
  }
}

/** Evidence of a listed source, and nothing but the page of a
 *  comparison source: its content is read, never kept (ADR-140). */
function checkEvidence(
  ctx: Context,
  path: string,
  item: QueueItem,
  sources: readonly ExternalSource[],
): void {
  let provenance = 0;
  let comparison = 0;
  const property = 'property' in item.subject ? item.subject.property : undefined;
  for (const evidence of item.evidence) {
    if (property !== undefined) checkValue(ctx, path, property, evidence.says, 'evidence says');
    const listed = sourceOfUrl(evidence.url, sources);
    if (listed?.id !== evidence.source) {
      ctx.findings.push({
        code: 'REVIEW_EVIDENCE_SOURCE',
        path,
        message: `${evidence.url} is not a page of "${evidence.source}"`
          + (listed === undefined ? ' nor of any listed source' : ` but of "${listed.id}"`),
      });
      continue;
    }
    if (listed.use === 'provenance') provenance += 1;
    else comparison += 1;
    if (listed.use === 'comparison' && evidence.says !== undefined) {
      ctx.findings.push({
        code: 'REVIEW_COMPARISON_CONTENT',
        path,
        message: `evidence of "${listed.id}" carries what it says: keep the page alone`,
      });
    }
  }
  if (provenance === 0 && comparison > 0 && item.proposed !== undefined && item.kind !== 'merge') {
    ctx.findings.push({
      code: 'REVIEW_COMPARISON_CONTENT',
      path,
      message: `a ${item.kind} item proposes a value no provenance source states`,
    });
  }
}

function checkItem(
  ctx: Context,
  path: string,
  item: QueueItem,
  sources: readonly ExternalSource[],
): void {
  checkSubject(ctx, path, item.subject);
  // A recent spoiler or an unreleased unit is about a unit the corpus
  // does not hold yet: its `since` names what is coming.
  if (item.since !== undefined && !SPOILER_QUEUE_KINDS.includes(item.kind)) {
    checkEntity(ctx, path, item.since);
  }
  if ('property' in item.subject) {
    checkValue(ctx, path, item.subject.property, item.current, 'current value');
    checkValue(ctx, path, item.subject.property, item.proposed, 'proposed value');
  }
  if (item.kind === 'merge') {
    if (typeof item.proposed === 'string') checkEntity(ctx, path, item.proposed);
    else {
      ctx.findings.push({
        code: 'REVIEW_UNKNOWN_ENTITY',
        path,
        message: 'a merge item proposes no entity id',
      });
    }
  }
  checkEvidence(ctx, path, item, sources);
}

/** Every reference of the review files resolves, every decision matches
 *  what it decides, and every URL sits on a listed source. `universe`
 *  limits the provenance check to that universe's entities. */
export function checkReviewFiles(
  files: ReviewFiles,
  entities: ReadonlyMap<string, LoadedEntity>,
  catalogue: ValidatedCatalogue,
  universe?: string,
): readonly ReviewFinding[] {
  const ctx: Context = { entities, catalogue, findings: [] };
  for (const file of files.decisions.values()) {
    checkEntity(ctx, file.path, file.entity);
    for (const d of file.decisions) checkDecision(ctx, file, d);
    checkConflicts(ctx, file);
  }
  for (const file of files.queue.values()) {
    checkEntity(ctx, file.path, file.entity);
    for (const item of file.items) checkItem(ctx, file.path, item, files.sources);
  }
  checkProvenance(ctx, files.sources, universe);
  return ctx.findings;
}
