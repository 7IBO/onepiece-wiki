/**
 * The part of a Japanese name a card has room to draw large: the given
 * name, last in a name written with « ・ » (モンキー・D・ルフィ gives ルフィ).
 */
const MAX_LARGE = 9;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** The first of a Japanese name's forms, without the note a source adds in brackets. */
export function bareName(ja: string | null): string | null {
  const bare = ja?.replace(/[（(].*$/u, '').trim() ?? '';
  return JAPANESE.test(bare) ? bare : null;
}

export function largeName(ja: string | null): string | null {
  const bare = bareName(ja);
  if (bare === null) return null;
  const parts = bare.split(/[・＝゠=\s]+/u).filter((part) => part !== '');
  const last = parts.at(-1);
  // A name written in Latin letters (A・O) has nothing to draw.
  if (last === undefined || !JAPANESE.test(last)) return null;
  return [...last].length <= MAX_LARGE ? last : null;
}

export function letterCount(text: string): number {
  return [...text].length;
}
