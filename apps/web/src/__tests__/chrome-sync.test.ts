/**
 * The home page the CDN shares was rendered without cookies (ADR-135).
 * A reader whose cookies say otherwise must get their own data; a
 * reader without cookies must not trigger a reload.
 */
import { describe, expect, test } from 'bun:test';
import {
  type ChromeCookies,
  type RenderedChrome,
  renderedForAnotherReader,
} from '../lib/chrome-sync';

const shared: RenderedChrome = {
  locale: 'en',
  progress: { manga: null, anime: null },
  progressUnset: true,
  bannerDismissed: false,
};

const none: ChromeCookies = { locale: undefined, progress: undefined, banner: undefined };

const progress = (cursor: object): string => encodeURIComponent(JSON.stringify(cursor));

describe('renderedForAnotherReader', () => {
  test('a visitor without cookies keeps the shared copy', () => {
    expect(renderedForAnotherReader(shared, none)).toBe(false);
  });

  test('a reader with a position reloads', () => {
    expect(renderedForAnotherReader(shared, { ...none, progress: progress({ manga: 50 }) })).toBe(
      true,
    );
  });

  test('a reader with a chosen language reloads when it differs', () => {
    expect(renderedForAnotherReader(shared, { ...none, locale: 'fr' })).toBe(true);
    expect(renderedForAnotherReader(shared, { ...none, locale: 'en' })).toBe(false);
  });

  test('a dismissed banner reloads', () => {
    expect(renderedForAnotherReader(shared, { ...none, banner: '1' })).toBe(true);
  });

  test('without a language cookie the server language stands', () => {
    expect(renderedForAnotherReader({ ...shared, locale: 'fr' }, none)).toBe(false);
  });

  test('a page rendered from the same cookies stays', () => {
    const own: RenderedChrome = {
      locale: 'fr',
      progress: { manga: 50, anime: 12 },
      progressUnset: false,
      bannerDismissed: true,
    };
    expect(
      renderedForAnotherReader(own, {
        locale: 'fr',
        progress: progress({ manga: 50, anime: 12 }),
        banner: '1',
      }),
    ).toBe(false);
  });

  test('an unreadable position cookie still differs from no cookie at all', () => {
    expect(renderedForAnotherReader(shared, { ...none, progress: 'garbage' })).toBe(true);
  });
});
