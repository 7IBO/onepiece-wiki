/**
 * The promise of the page colours: ink reads on every hue, and a hue
 * comes from the address alone. The lightness and the strength are read
 * from the stylesheet, so a change there is checked too.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pageHue, SPREAD, typeHue } from '../hue';

const css = readFileSync(resolve(import.meta.dir, '../../app/globals.css'), 'utf8');

function rgbOf(l: number, c: number, h: number): readonly number[] {
  const a = c * Math.cos(h * Math.PI / 180);
  const b = c * Math.sin(h * Math.PI / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

const luminance = ([r = 0, g = 0, b = 0]: readonly number[]): number =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;

function hexLuminance(token: string): number {
  const hex = new RegExp(`--color-${token}: #([0-9a-f]{6})`).exec(css)?.[1] ?? '';
  return luminance([0, 2, 4].map((at) => {
    const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }));
}

function hueLuminance(role: string, hue: number): number {
  const found = new RegExp(`--${role}: oklch\\(([\\d.]+) ([\\d.]+) var\\(--h\\)\\)`).exec(css);
  return luminance(rgbOf(Number(found?.[1]), Number(found?.[2]), hue));
}

const contrast = (a: number, b: number): number =>
  (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const HUES = Array.from({ length: 72 }, (_, i) => i * 5);

describe('page hues', () => {
  it.each(['hero', 'deep', 'soft'])('keeps ink readable on `%s`, whatever the hue', (role) => {
    for (const hue of HUES) {
      expect(contrast(hexLuminance('fg'), hueLuminance(role, hue))).toBeGreaterThan(4.5);
    }
  });

  it('keeps labels and links readable on the soft tint', () => {
    for (const hue of HUES) {
      for (const token of ['fg-2', 'fg-3', 'link']) {
        expect(contrast(hexLuminance(token), hueLuminance('soft', hue))).toBeGreaterThan(4.5);
      }
    }
  });

  it('gives a page the same hue every time, and spreads people over all of them', () => {
    expect(pageHue('character', 'nami')).toBe(pageHue('character', 'nami'));
    const seen = new Set(Array.from({ length: 200 }, (_, i) => pageHue('character', `c-${i}`)));
    expect(seen.size).toBe(SPREAD.length);
  });

  it('gives a type outside the list the default hue', () => {
    expect(pageHue('unheard-of', 'x')).toBe(typeHue('another'));
  });
});
