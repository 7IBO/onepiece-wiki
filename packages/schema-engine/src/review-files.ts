/**
 * The contributor-workflow files of each universe (ADR-140): the
 * allow-list of external sources, the decisions registry and the review
 * queue. Loaded and checked by `bun run check:review`; every finding
 * here blocks CI, because a malformed file or a source outside the list
 * would reach `main` unnoticed otherwise.
 */
import {
  type DecisionFile,
  DecisionFile as DecisionFileSchema,
  type ExternalSource,
  ExternalSourcesFile,
  type QueueFile,
  QueueFile as QueueFileSchema,
  type ReviewSubject,
  sourceOfUrl,
} from '@onepiece-wiki/schemas';
import { join } from 'node:path';
import type { z } from 'zod';
import { type DataSource, fsDataSource } from './data-source.ts';
import type { LoadedEntity } from './entity-loader.ts';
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
  for (const type of await source.listSubdirectories(dir)) {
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

function checkProvenance(ctx: Context, sources: readonly ExternalSource[]): void {
  const types = attestationTypes(ctx.catalogue);
  for (const entity of ctx.entities.values()) {
    if (!types.has(entity.type)) continue;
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

/** Every reference of the review files resolves, and every URL sits on
 *  a listed source. */
export function checkReviewFiles(
  files: ReviewFiles,
  entities: ReadonlyMap<string, LoadedEntity>,
  catalogue: ValidatedCatalogue,
): readonly ReviewFinding[] {
  const ctx: Context = { entities, catalogue, findings: [] };
  for (const file of files.decisions.values()) {
    checkEntity(ctx, file.path, file.entity);
    for (const d of file.decisions) {
      if ('property' in d) checkProperty(ctx, file.path, d.property);
      if ('relation' in d) checkSubject(ctx, file.path, { relation: d.relation, target: d.target });
      if ('other' in d) checkEntity(ctx, file.path, d.other);
    }
  }
  for (const file of files.queue.values()) {
    checkEntity(ctx, file.path, file.entity);
    for (const item of file.items) {
      checkSubject(ctx, file.path, item.subject);
      for (const evidence of item.evidence) {
        const listed = sourceOfUrl(evidence.url, files.sources);
        if (listed?.id === evidence.source) continue;
        ctx.findings.push({
          code: 'REVIEW_EVIDENCE_SOURCE',
          path: file.path,
          message: `${evidence.url} is not a page of "${evidence.source}"`
            + (listed === undefined ? ' nor of any listed source' : ` but of "${listed.id}"`),
        });
      }
    }
  }
  checkProvenance(ctx, files.sources);
  return ctx.findings;
}
