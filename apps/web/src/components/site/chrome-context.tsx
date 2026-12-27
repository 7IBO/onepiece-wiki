'use client';
/**
 * Lets any button of a page open the site's search or position sheet,
 * which live once in the layout.
 */
import { createContext, useContext } from 'react';
import type { Axis } from '../../lib/position';

export type ChromeApi = {
  readonly openSearch: (query?: string) => void;
  readonly openPosition: (axis?: Axis) => void;
};

const noop: ChromeApi = { openSearch: () => undefined, openPosition: () => undefined };

export const ChromeContext = createContext<ChromeApi>(noop);

export function useChrome(): ChromeApi {
  return useContext(ChromeContext);
}
