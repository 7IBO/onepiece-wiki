#!/usr/bin/env bun
// Keeps the code small enough to read: a file under its line limit, a
// comment block under its own, and no block of code copied in two places.
// Files that were already over a limit are listed in quality-baseline.json
// with a ceiling: they may shrink, never grow past it. `--update` lowers
// the entries of the files the branch changed to what they hold now;
// `--init` writes the first baseline of a repository adopting the check.
// `bun run check:quality`, and in CI with the lint.
// Copied from 7IBO/socle, outils/scripts, at commit 5b07039 (01/12).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Lines a file may hold: code, then tests. */
export const MAX_LINES = { code: 600, test: 1000 };
/** Lines a comment block may hold, code and tests alike. */
export const MAX_COMMENT = 12;

// Adapt to the repository: what is measured, what is not, where clones
// are looked for. The rest of the file does not change between apps.
const BASELINE = 'scripts/quality-baseline.json';
const CODE = /\.(ts|tsx|mts|mjs|js|css)$/;
/** Data and generated files: their length says nothing of their design. */
const SKIPPED = [
  /(^|\/)i18n\/messages\//,
  /(^|\/)migrations\//,
  /(^|\/)components\/ui\//, // shadcn and other generated primitives
  /(^|\/)generated\//,
  /(^|\/)meta-schemas\//,
  /\.gen\.ts$/, // TanStack Router's route tree
  /\.d\.ts$/,
];
/** Folders jscpd reads, and what it skips besides tests and SKIPPED. */
const CLONE_SOURCES = ['.'];
const CLONE_IGNORE = [
  '**/node_modules/**',
  '**/.next/**',
  '**/dist/**',
  '**/*.test.*',
  '**/test/**',
  '**/i18n/messages/**',
  '**/migrations/**',
  '**/components/ui/**',
  '**/generated/**',
  '**/meta-schemas/**',
  '**/*.gen.ts',
  '**/.output/**',
  '**/.tanstack/**',
  'data/**',
];

export type Baseline = {
  /** A file over its line limit, and the length it may not pass. */
  files: Record<string, number>;
  /** A file's comment blocks over the limit: their lengths, longest first. */
  comments: Record<string, number[]>;
  /** "a <-> b": the copied blocks two files may keep. */
  clones: Record<string, number>;
};

export const isTest = (file: string) => /\.test\.tsx?$/.test(file) || /(^|\/)test\//.test(file);

export const checked = (file: string) => CODE.test(file) && !SKIPPED.some((re) => re.test(file));

export const lineCount = (text: string) =>
  text.endsWith('\n') ? text.split('\n').length - 1 : text.split('\n').length;

/** The comment blocks of a file: consecutive lines holding only a comment. */
export function commentBlocks(
  text: string,
): { line: number; length: number; }[] {
  const blocks: { line: number; length: number; }[] = [];
  let open = false; // inside /* ... */
  let start = 0;
  let length = 0;
  const lines = text.split('\n');
  lines.forEach((raw, i) => {
    const line = raw.trim();
    let comment = open;
    if (!open && /^(\/\/|\/\*|\{\/\*)/.test(line)) {
      comment = true;
      open = /^\{?\/\*/.test(line) && !line.includes('*/');
    } else if (open && line.includes('*/')) open = false;
    if (comment) {
      if (length === 0) start = i + 1;
      length++;
    }
    if ((!comment || i === lines.length - 1) && length > 0) {
      blocks.push({ line: start, length });
      length = 0;
    }
  });
  return blocks;
}

export const longComments = (text: string) =>
  commentBlocks(text).filter((b) => b.length > MAX_COMMENT);

export const pair = (a: string, b: string) => [a, b].sort().join(' <-> ');

export type Measure = {
  lines: Record<string, number>;
  comments: Record<string, number[]>;
  clones: Record<string, number>;
};

/** The long blocks of a file, longest first. */
export const longLengths = (text: string) =>
  longComments(text)
    .map((b) => b.length)
    .sort((a, b) => b - a);

/** Whether each block is within the one at its rank, and no block more. */
const within = (now: number[], allowed: number[]) =>
  now.length <= allowed.length && now.every((n, i) => n <= allowed[i]!);

/** What a measure breaks against the baseline, and what it outgrew. */
export function compare(now: Measure, baseline: Baseline) {
  const errors: string[] = [];
  for (const [file, lines] of Object.entries(now.lines)) {
    const limit = MAX_LINES[isTest(file) ? 'test' : 'code'];
    const ceiling = baseline.files[file] ?? limit;
    if (lines > ceiling) {
      errors.push(
        `${file}: ${lines} lines, over ${ceiling}. Split it by what each part does.`,
      );
    }
  }
  for (const [file, blocks] of Object.entries(now.comments)) {
    const allowed = baseline.comments[file] ?? [];
    if (!within(blocks, allowed)) {
      errors.push(
        `${file}: comment block(s) of ${blocks.join(', ')} lines, over ${MAX_COMMENT}`
          + (allowed.length ? ` (kept: ${allowed.join(', ')})` : '')
          + '. Say why in a few lines; the how belongs in the code or in docs/.',
      );
    }
  }
  for (const [key, count] of Object.entries(now.clones)) {
    const allowed = baseline.clones[key] ?? 0;
    if (count > allowed) {
      errors.push(
        `${key}: ${count} copied block(s)`
          + (allowed ? ` (${allowed} allowed)` : '')
          + '. Share one function or component.',
      );
    }
  }
  return errors;
}

/**
 * The baseline lowered to what the code holds now, never raised: only the
 * entries `touched` names (the files a branch changed), so that two pull
 * requests merged one after the other do not undo each other's room.
 */
export function lowered(
  now: Measure,
  baseline: Baseline,
  touched: (file: string) => boolean = () => true,
): Baseline {
  const sorted = <T>(entries: [string, T][]) =>
    Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
  const files = Object.entries(baseline.files).flatMap(([file, ceiling]) => {
    if (!touched(file)) return [[file, ceiling] as [string, number]];
    const lines = Math.min(ceiling, now.lines[file] ?? 0);
    const passes = lines <= MAX_LINES[isTest(file) ? 'test' : 'code'];
    return passes ? [] : [[file, lines] as [string, number]];
  });
  const comments = Object.entries(baseline.comments).flatMap(([file, kept]) => {
    if (!touched(file)) return [[file, kept] as [string, number[]]];
    const blocks = (now.comments[file] ?? [])
      .slice(0, kept.length)
      .map((n, i) => Math.min(n, kept[i]!));
    return blocks.length ? [[file, blocks] as [string, number[]]] : [];
  });
  const clones = Object.entries(baseline.clones).flatMap(([key, count]) => {
    if (!key.split(' <-> ').some(touched)) {
      return [[key, count] as [string, number]];
    }
    const left = Math.min(count, now.clones[key] ?? 0);
    return left ? [[key, left] as [string, number]] : [];
  });
  return {
    files: sorted(files),
    comments: sorted(comments),
    clones: sorted(clones),
  };
}

/** The files this branch changed from main, committed or not. */
function changedFiles(): Set<string> | null {
  try {
    const list = (args: string[]) =>
      execFileSync('git', args, { encoding: 'utf8' })
        .split('\n')
        .filter(Boolean);
    const base = execFileSync('git', ['merge-base', 'origin/main', 'HEAD'], {
      encoding: 'utf8',
    }).trim();
    return new Set([
      ...list(['diff', '--name-only', base]),
      ...list(['ls-files', '--others', '--exclude-standard']),
    ]);
  } catch {
    return null; // no origin/main: everything
  }
}

/**
 * Blocks of 10 lines or more copied between or within files (jscpd). Files
 * past 1,000 lines are jscpd's to skip: none can be added, the line limit
 * stops it, and reading the few listed ones doubles the run.
 */
function clones(): Record<string, number> {
  const out = mkdtempSync(join(tmpdir(), 'jscpd-'));
  try {
    execFileSync(
      'node_modules/.bin/jscpd',
      [
        '--min-lines',
        '10',
        '--min-tokens',
        '80',
        '--silent',
        '--gitignore',
        '--format',
        'typescript,tsx,javascript,css',
        '--ignore',
        CLONE_IGNORE.join(','),
        '--reporters',
        'json',
        '--output',
        out,
        ...CLONE_SOURCES,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const report = JSON.parse(
      readFileSync(join(out, 'jscpd-report.json'), 'utf8'),
    );
    const found: Record<string, number> = {};
    for (
      const c of report.duplicates as {
        firstFile: { name: string; };
        secondFile: { name: string; };
      }[]
    ) {
      const key = pair(c.firstFile.name, c.secondFile.name);
      found[key] = (found[key] ?? 0) + 1;
    }
    return found;
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

function measure(): Measure {
  const files = execFileSync('git', ['ls-files', '-z'], {
    encoding: 'utf8',
    // The list of files passed the default of 1 MiB.
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter((f) => f && checked(f));
  const now: Measure = { lines: {}, comments: {}, clones: {} };
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue; // listed by git, deleted in the working tree
    }
    now.lines[file] = lineCount(text);
    const long = longLengths(text);
    if (long.length) now.comments[file] = long;
  }
  now.clones = clones();
  return now;
}

/** The baseline of a repository adopting the check: what it holds today. */
export function initial(now: Measure): Baseline {
  const files = Object.entries(now.lines).filter(
    ([file, lines]) => lines > MAX_LINES[isTest(file) ? 'test' : 'code'],
  );
  const sorted = <T>(entries: [string, T][]) =>
    Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
  return {
    files: sorted(files),
    comments: sorted(Object.entries(now.comments)),
    clones: sorted(Object.entries(now.clones)),
  };
}

const write = (baseline: Baseline) =>
  writeFileSync(
    BASELINE,
    JSON.stringify(baseline, null, 2).replace(
      /\[\s+([\d,\s]+?)\s+\]/g,
      (_, list: string) => `[${list.split(/,\s*/).join(', ')}]`,
    ) + '\n',
  );

if (import.meta.main) {
  const now = measure();
  if (process.argv.includes('--init')) {
    if (existsSync(BASELINE) && !process.argv.includes('--force')) {
      console.error(
        `check:quality: ${BASELINE} exists; --init --force replaces it, raising every ceiling`,
      );
      process.exit(1);
    }
    write(initial(now));
    console.log(`check:quality: ${BASELINE} written from the code as it is`);
    process.exit(0);
  }
  const baseline: Baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
  if (process.argv.includes('--update')) {
    const changed = process.argv.includes('--all') ? null : changedFiles();
    const touched = changed ? (f: string) => changed.has(f) : () => true;
    write(lowered(now, baseline, touched));
    console.log(
      `check:quality: ${BASELINE} lowered for ${changed ? `${changed.size} changed` : 'all'} files`,
    );
    process.exit(0);
  }
  const errors = compare(now, baseline);
  if (errors.length > 0) {
    console.error(`check:quality: ${errors.length} problem(s)\n`);
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(
    `check:quality: ${Object.keys(now.lines).length} files within their limits`,
  );
}
