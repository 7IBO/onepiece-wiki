/** How a number's unit is written: « 432 cm », « 19 ans », « ฿3 Md ». */
import type { Locale } from './views.ts';

const UNITS: Readonly<Record<string, Readonly<Record<Locale, string>>>> = {
  hour: { en: 'hours', fr: 'heures' },
  years: { en: 'years', fr: 'ans' },
};

/** Units written as a sign before the number, as on a wanted poster. */
const SIGNS: Readonly<Record<string, string>> = { berry: '฿' };

/** A unit with no wording of its own (cm, kg) is its own symbol. */
export function withUnit(formatted: string, unit: string, locale: Locale): string {
  const sign = SIGNS[unit];
  return sign === undefined ? `${formatted} ${UNITS[unit]?.[locale] ?? unit}` : sign + formatted;
}
