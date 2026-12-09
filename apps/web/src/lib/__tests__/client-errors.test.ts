import { clientErrorSchema } from '@onepiece-wiki/console-errors';
import { describe, expect, test } from 'bun:test';
import { isOwnCode, toClientErrorBody } from '../client-errors';

describe('client errors', () => {
  test('the body the browser posts passes the relay check', () => {
    const error = new TypeError('x'.repeat(5_000));
    const body = toClientErrorBody(error, '/character/monkey-d-luffy');
    expect(clientErrorSchema.safeParse(body).success).toBe(true);
    expect(clientErrorSchema.safeParse(toClientErrorBody('plain', '/')).success).toBe(true);
  });

  test('only the site own scripts count', () => {
    expect(isOwnCode('https://onepiece.wiki/assets/index.js', 'https://onepiece.wiki')).toBe(true);
    expect(isOwnCode('chrome-extension://abc/content.js', 'https://onepiece.wiki')).toBe(false);
    expect(isOwnCode(undefined, 'https://onepiece.wiki')).toBe(false);
  });
});
