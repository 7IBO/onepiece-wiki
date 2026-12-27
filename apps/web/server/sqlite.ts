/**
 * A read-only SQLite handle that works under both runtimes of this app:
 * the site is served by Next.js on Node (`node:sqlite`), and its tests
 * run under Bun (`bun:sqlite`). Both drivers prepare a statement and
 * answer `all` and `get` the same way, except that Node answers
 * `undefined` where Bun answers `null` for a missing row: `get` returns
 * `null` here in both.
 *
 * The drivers are reached through `process.getBuiltinModule`, which no
 * bundler follows, so neither name ever reaches a build graph.
 */
import type { Database as BunDatabase } from 'bun:sqlite';

/** A value a statement may bind. */
export type SqlValue = string | number | null;

export type ReadStatement = {
  readonly all: (...params: SqlValue[]) => Record<string, unknown>[];
  readonly get: (...params: SqlValue[]) => Record<string, unknown> | null;
};

export type ReadDatabase = {
  readonly prepare: (sql: string) => ReadStatement;
};

type BunModule = { readonly Database: typeof BunDatabase; };

function openUnderBun(path: string): ReadDatabase {
  const { Database } = process.getBuiltinModule(
    'bun:sqlite' as 'node:sqlite',
  ) as unknown as BunModule;
  const db = new Database(path, { readonly: true });
  return {
    prepare: (sql) => {
      const statement = db.prepare(sql);
      return {
        all: (...params) => statement.all(...params) as Record<string, unknown>[],
        get: (...params) => (statement.get(...params) as Record<string, unknown> | null) ?? null,
      };
    },
  };
}

function openUnderNode(path: string): ReadDatabase {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
  const db = new DatabaseSync(path, { readOnly: true });
  return {
    prepare: (sql) => {
      const statement = db.prepare(sql);
      return {
        all: (...params) => statement.all(...params) as Record<string, unknown>[],
        get: (...params) =>
          (statement.get(...params) as Record<string, unknown> | undefined) ?? null,
      };
    },
  };
}

/** Opens the artifact read-only with the driver of the running runtime. */
export function openReadOnly(path: string): ReadDatabase {
  return process.versions['bun'] === undefined ? openUnderNode(path) : openUnderBun(path);
}
