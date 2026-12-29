/**
 * When the story gives a character's name, as their page cites it.
 *
 * A page is titled by the name known today, and its infobox dates the
 * character at their first drawing: Rayleigh is drawn in chapter 19 and
 * named in chapter 500. A name dated at the debut would tell a reader who
 * someone is hundreds of chapters early, so a name is dated only when a
 * reference of the page says where it is given. In doubt this answers
 * null: an undated name waits for a human, a wrong date spoils.
 */
import { cleanValue, parseQrefs, parseTemplatesDeep, type WikiTemplate } from './wikitext.ts';

export type NameReveal = {
  /** `named`: a reference says this name is given there. `hint`: it gives
   *  part of the name, or presents the character. A hint helps the human
   *  who dates the name and never dates it: Hocker is introduced in
   *  chapter 12, and only a databook names him. */
  readonly by: 'named' | 'hint';
  readonly source: string;
};

/** Notes about a name that is not the character's, or not its reveal. */
const NOT_THE_NAME =
  /\b(?:origin|meaning|source|reason|inspiration|spelling|alternate|other|alias|epithet|codename|fruit|crew|ship|sword|weapon|technique|attack|rifle)\b|\bromani[sz]ed|\bnamed after\b|\bnames?\b.{0,20}\bof\b/i;
const NAME_GIVEN =
  /\bnames?\b.{0,40}\b(?:revealed|given|mentioned|stated|confirmed|shown|called)\b|\b(?:is|are|was|were) (?:first |finally )?named\b/i;
/** A note that says what is NOT told. */
const DENIED = /\b(?:not|never|unknown|unnamed|yet)\b|n['’]t\b/i;
/** The name behind the one used so far: the page is titled by it. */
const FULL_NAME =
  /\b(?:full|real|true|birth) (?:names?|identity)\b.{0,40}\b(?:revealed|given|stated|confirmed|shown)\b/i;
/** « Kaku reveals his true identity »: who speaks is not who is named. */
const TOLD_BY =
  /\b(?:reveal|confirm|state|give|mention)\w*\b.{0,40}\b(?:full|real|true|birth) (?:name|identity)\b/i;
const INTRODUCED =
  /\b(?:is|are|was|were) (?:first |finally |formally |officially )*introduced\b|\bintroduces? (?:him|her|them|it)self\b/i;

function wordsIn(text: string): readonly string[] {
  return text.toLowerCase().replace(/['’]s?(?=\s|$)/g, '').match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** What comes before the verb names this character and nothing else:
 *  « Kid's brother's name » and « The Hyougoro Family » do not. */
function isSubject(before: string, title: ReadonlySet<string>): boolean {
  if (/^\s*(?:his|her|their|its)\s*$/i.test(before)) return true;
  const words = wordsIn(before).filter((word) => word !== 'the');
  return words.length > 0 && words.every((word) => title.has(word));
}

/** Chapter 0 is a prologue printed after chapter 562: it dates nothing. */
function chapterOf(source: string): number | null {
  const n = /^manga-chapter:([1-9]\d*)$/.exec(source)?.[1];
  return n === undefined ? null : Number(n);
}

/** The chapter a reference cites, else the first source it cites; null
 *  for a source we cannot name (`data=blue deep`, a databook). */
function sourceOf(template: WikiTemplate): string | null {
  const args = Object.entries(template.named).map(([key, value]) => `|${key}=${value}`).join('');
  const sources = parseQrefs(`{{Qref${args}}}`).map((s) => s.sourceId)
    .filter((id) => id !== 'manga-chapter:0');
  return sources.find((id) => chapterOf(id) !== null) ?? sources[0] ?? null;
}

/** Chapters in order; a column or a card after them, since nothing says
 *  which chapter it follows. */
function inOrder(sources: readonly string[]): readonly string[] {
  const at = (source: string): number => chapterOf(source) ?? Number.MAX_SAFE_INTEGER;
  return [...sources].sort((a, b) => at(a) - at(b));
}

/** The source that gives the name in the page's title, a hint of where to
 *  look for it, or null when the page's references say nothing safe. */
export function nameReveal(title: string, wikitext: string): NameReveal | null {
  const words = new Set(wordsIn(title.replace(/\([^)]*\)/g, '')));
  const full: string[] = [];
  const given: string[] = [];
  const hints: string[] = [];
  // Another name first (« Mr. 3's real name is revealed », on Galdino's
  // page), or a full name given where we cannot say.
  let hidden = false;

  for (const template of parseTemplatesDeep(wikitext)) {
    if (template.name.toLowerCase() !== 'qref') continue;
    const note = cleanValue(template.positional.at(-1) ?? '');
    if (NOT_THE_NAME.test(note) || DENIED.test(note)) continue;
    if (TOLD_BY.test(note)) {
      hidden = true;
      continue;
    }
    const fullName = FULL_NAME.exec(note);
    const says = fullName ?? NAME_GIVEN.exec(note) ?? INTRODUCED.exec(note);
    if (says === null) continue;
    const before = note.slice(0, says.index);
    const source = sourceOf(template);
    if (fullName !== null) {
      // An identity told is a whole name only when the name is one word.
      const whole = words.size === 1 || !/\bidentity\b/i.test(fullName[0]);
      if (whole && isSubject(before, words) && source !== null) full.push(source);
      else hidden = true;
      continue;
    }
    if (!isSubject(before, words) || source === null) continue;
    // « Marco's name » is not the name « Polo Marco ».
    const whole = NAME_GIVEN.test(note)
      && (words.size === 1 || [...words].every((word) => wordsIn(before).includes(word)));
    (whole ? given : hints).push(source);
  }

  if (hidden) return null;
  const named = inOrder(full).at(-1) ?? inOrder(given)[0];
  if (named !== undefined) return { by: 'named', source: named };
  const [hint] = inOrder(hints);
  return hint === undefined ? null : { by: 'hint', source: hint };
}
