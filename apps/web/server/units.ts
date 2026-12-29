/** A number's unit as it is written after it: « 432 cm », « 19 ans ». */
import type { Locale } from './views.ts';

const UNITS: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
  berry: { en: 'Berry', fr: 'Berry' },
  hour: { en: 'hours', fr: 'heures' },
  years: { en: 'years', fr: 'ans' },
};

/** A unit with no wording of its own (cm, kg) is its own symbol. */
export function unitLabel(unit: string, locale: Locale): string {
  return UNITS[unit]?.[locale] ?? unit;
}
