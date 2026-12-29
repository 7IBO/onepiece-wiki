/**
 * Approving a PR that carries a staged image: the first approval moves
 * the image, the second merges. GitHub and R2 are stand-ins that record
 * what they are asked.
 */
import type { GitHubAppConfig, Octokit } from '@onepiece-wiki/github-client';
import { beforeEach, describe, expect, mock, test } from 'bun:test';
import type { R2Config } from '../r2.ts';

const calls: string[] = [];

class Command {
  constructor(readonly input: { readonly Key: string; readonly CopySource?: string; }) {}
}
class CopyObjectCommand extends Command {}
class DeleteObjectCommand extends Command {}
class S3Client {
  async send(command: Command): Promise<void> {
    const { CopySource, Key } = command.input;
    calls.push(CopySource === undefined ? `delete ${Key}` : `copy ${CopySource} to ${Key}`);
  }
}
mock.module('@aws-sdk/client-s3', () => ({ S3Client, CopyObjectCommand, DeleteObjectCommand }));

const { isImageEntityPath, promoteAndMergePR, rejectAndCleanupPR } = await import(
  '../admin-promote.ts'
);

const PATH = 'data/universes/one-piece/entities/image/robin.json';
const STAGED = '{"url":"staging://pending/2026/robin.webp"}';
const cfg = { dataRepo: { owner: 'o', repo: 'r' } } as GitHubAppConfig;
const r2: R2Config = {
  accountId: 'a',
  accessKeyId: 'k',
  secretAccessKey: 's',
  bucket: 'b',
  publicBaseUrl: 'https://images.test',
  maxUploadBytes: 1,
};
let content = STAGED;

const octokit = {
  pulls: {
    get: async () => ({
      data: {
        number: 7,
        title: 'Robin',
        body: '',
        state: 'open',
        merged: false,
        head: { ref: 'edit/robin', sha: 'h' },
        base: { ref: 'main' },
        user: { login: 'someone' },
      },
    }),
    listFiles: async () => ({ data: [{ filename: PATH, status: 'added' }] }),
    merge: async () => {
      calls.push('merge');
      return { data: { merged: true, sha: 'merged' } };
    },
    update: async () => {
      calls.push('close');
      return { data: {} };
    },
  },
  repos: {
    getContent: async () => ({
      data: {
        type: 'file',
        path: PATH,
        sha: 'f',
        content: Buffer.from(content).toString('base64'),
      },
    }),
    createOrUpdateFileContents: async (params: { readonly content: string; }) => {
      content = Buffer.from(params.content, 'base64').toString('utf8');
      calls.push('commit');
      return { data: { commit: { sha: 'c' }, content: { sha: 'n' } } };
    },
  },
} as unknown as Octokit;

const args = { octokit, cfg, r2, prNumber: 7 };

beforeEach(() => {
  calls.length = 0;
  content = STAGED;
});

describe('a PR that carries a staged image', () => {
  test('its files are found by the path GitHub gives', () => {
    expect(isImageEntityPath(PATH)).toBe(true);
    expect(isImageEntityPath('data/universes/one-piece/entities/character/nami.json')).toBe(false);
    expect(isImageEntityPath(`docs/${PATH}`)).toBe(false);
  });

  test('the first approval moves the image and leaves the merge to the checks', async () => {
    const outcome = await promoteAndMergePR({ ...args, approverLogin: 'admin' });
    expect(outcome.mergedSha).toBeNull();
    expect(content).toBe('{"url":"https://images.test/images/2026/robin.webp"}');
    expect(calls).toEqual([
      'copy b/pending/2026/robin.webp to images/2026/robin.webp',
      'commit',
      'delete pending/2026/robin.webp',
    ]);
  });

  test('the second approval merges, with nothing left to move', async () => {
    await promoteAndMergePR({ ...args, approverLogin: 'admin' });
    calls.length = 0;
    const outcome = await promoteAndMergePR({ ...args, approverLogin: 'admin' });
    expect(outcome.mergedSha).toBe('merged');
    expect(calls).toEqual(['merge']);
  });

  test('a rejection closes it and deletes the staged file', async () => {
    const outcome = await rejectAndCleanupPR(args);
    expect(outcome.deletedKeys).toEqual(['pending/2026/robin.webp']);
    expect(calls).toEqual(['close', 'delete pending/2026/robin.webp']);
  });
});
