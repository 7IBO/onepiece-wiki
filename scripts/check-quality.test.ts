import { describe, expect, test } from 'bun:test';

import {
  checked,
  commentBlocks,
  compare,
  initial,
  isTest,
  lineCount,
  longComments,
  lowered,
  MAX_COMMENT,
  pair,
} from './check-quality';

const empty = { files: {}, comments: {}, clones: {} };
const lines = (n: number, text: string) => Array(n).fill(text).join('\n');

describe('check:quality', () => {
  test('data and generated files are not measured', () => {
    expect(checked('lib/catalog/fiche.ts')).toBe(true);
    expect(checked('app/globals.css')).toBe(true);
    expect(checked('lib/i18n/messages/fr.ts')).toBe(false);
    expect(checked('packages/db/migrations/0001_a.sql')).toBe(false);
    expect(checked('components/ui/button.tsx')).toBe(false);
    expect(checked('docs/deploying.md')).toBe(false);
  });

  test('a test is a test file or a file under test/', () => {
    expect(isTest('scripts/a.test.ts')).toBe(true);
    expect(isTest('packages/worker/test/fixtures.ts')).toBe(true);
    expect(isTest('lib/testing.ts')).toBe(false);
  });

  test('a final newline is not a line', () => {
    expect(lineCount('a\nb\n')).toBe(2);
    expect(lineCount('a\nb')).toBe(2);
  });

  test('comment blocks are runs of comment lines, of every kind', () => {
    const text = [
      '// one',
      '// two',
      'const a = 1 // not a block',
      '/**',
      ' * three',
      ' */',
      '<div>',
      '  {/* jsx */}',
      '</div>',
    ].join('\n');
    expect(commentBlocks(text)).toEqual([
      { line: 1, length: 2 },
      { line: 4, length: 3 },
      { line: 8, length: 1 },
    ]);
  });

  test('a block that ends the file is counted', () => {
    expect(commentBlocks('x\n// a\n// b')).toEqual([{ line: 2, length: 2 }]);
  });

  test('only blocks over the limit are long', () => {
    expect(longComments(lines(MAX_COMMENT, '// a'))).toEqual([]);
    expect(longComments(lines(MAX_COMMENT + 1, '// a'))).toHaveLength(1);
  });

  test('a file over its limit fails, unless the baseline gives it room', () => {
    const now = {
      lines: { 'lib/a.ts': 700, 'lib/a.test.ts': 900 },
      comments: {},
      clones: {},
    };
    expect(compare(now, empty)).toHaveLength(1);
    expect(compare(now, { ...empty, files: { 'lib/a.ts': 720 } })).toEqual([]);
    expect(compare(now, { ...empty, files: { 'lib/a.ts': 650 } })).toHaveLength(
      1,
    );
  });

  test('long comments and clones fail past what the baseline keeps', () => {
    const key = pair('b.ts', 'a.ts');
    expect(key).toBe('a.ts <-> b.ts');
    const now = {
      lines: {},
      comments: { 'a.ts': [20, 14] },
      clones: { [key]: 1 },
    };
    expect(compare(now, empty)).toHaveLength(2);
    const kept = {
      files: {},
      comments: { 'a.ts': [20, 14] },
      clones: { [key]: 1 },
    };
    expect(compare(now, kept)).toEqual([]);
    // A kept block that grows, or one more long block, fails.
    expect(
      compare({ ...now, comments: { 'a.ts': [21, 14] } }, kept),
    ).toHaveLength(1);
    expect(
      compare({ ...now, comments: { 'a.ts': [20, 14, 13] } }, kept),
    ).toHaveLength(1);
  });

  test('an update lowers the ceilings and drops what passes, never raises', () => {
    const baseline = {
      files: { 'a.ts': 800, 'b.ts': 900, 'gone.ts': 700 },
      comments: { 'a.ts': [30, 20], 'b.ts': [15] },
      clones: { 'a.ts <-> b.ts': 2 },
    };
    const now = {
      lines: { 'a.ts': 750, 'b.ts': 500 },
      comments: { 'a.ts': [40, 14, 13] },
      clones: { 'a.ts <-> b.ts': 1 },
    };
    expect(lowered(now, baseline)).toEqual({
      files: { 'a.ts': 750 },
      comments: { 'a.ts': [30, 14] },
      clones: { 'a.ts <-> b.ts': 1 },
    });
  });

  test('an update leaves the files the branch did not change', () => {
    const baseline = {
      files: { 'a.ts': 800, 'b.ts': 900 },
      comments: { 'b.ts': [15] },
      clones: { 'b.ts <-> c.ts': 1 },
    };
    const now = {
      lines: { 'a.ts': 700, 'b.ts': 700 },
      comments: {},
      clones: {},
    };
    expect(lowered(now, baseline, (f) => f === 'a.ts')).toEqual({
      files: { 'a.ts': 700, 'b.ts': 900 },
      comments: { 'b.ts': [15] },
      clones: { 'b.ts <-> c.ts': 1 },
    });
  });
});

describe('check:quality --init', () => {
  test('keeps only what is over a limit', () => {
    const now = {
      lines: { 'lib/a.ts': 700, 'lib/b.ts': 10, 'lib/a.test.ts': 900 },
      comments: { 'lib/a.ts': [20] },
      clones: { 'lib/a.ts <-> lib/b.ts': 1 },
    };
    expect(initial(now)).toEqual({
      files: { 'lib/a.ts': 700 },
      comments: { 'lib/a.ts': [20] },
      clones: { 'lib/a.ts <-> lib/b.ts': 1 },
    });
  });
});
