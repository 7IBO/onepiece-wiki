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
import {
  cleanValue,
  parseQrefs,
  parseTemplatesDeep,
  type QrefSource,
  type WikiTemplate,
} from './wikitext.ts';

export type NameReveal = {
  /** `named`: a reference says the name is given there. `introduced`: it
   *  says the character is presented there. */
  readonly by: 'named' | 'introduced';
  readonly source: string;
};

/** Notes about a name that is not the character's, or not its reveal. */
const NOT_THE_NAME =
  /\b(?:origin|meaning|source|reason|inspiration|spelling|alternate|other|alias|epithet|codename|fruit|crew|ship|sword|weapon|technique|attack|rifle)\b|\bromani[sz]ed|\bnamed after\b|\bnames?\b.{0,20}\bof\b/i;
const NAME_GIVEN =
  /\bnames?\b.{0,40}\b(?:revealed|given|mentioned|stated|confirmed|shown|called)\b|\b(?:is|are|was|were) (?:first |finally )?named\b/i;
/** The name behind the one used so far: the page is titled by it. */
const FULL_NAME =
  /\b(?:full|real|true|birth) (?:names?|identity)\b.{0,40}\b(?:revealed|given|stated|confirmed|shown)\b/i;
const INTRODUCED =
  /\b(?:is|are|was|were) (?:first |finally |formally |officially )*introduced\b|\bintroduces? (?:him|her|them|it)self\b/i;

/** « Igaram is introduced as Mr. 8 »: presented under another name. */
const UNDER_ANOTHER_NAME = /\bintroduced\b.* as \p{Lu}/u;

/** Past this many chapters already lived through, « is introduced » is a
 *  return (Koby in chapter 432), not the presentation. */
const SEEN_BEFORE = 4;

function wordsOf(title: string): ReadonlySet<string> {
  return new Set(title.replace(/\([^)]*\)/g, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
}

/** What comes before the verb names this character and nobody else:
 *  « The Hyougoro Family is introduced » is not about Hyougoro. */
function isSubject(before: string, title: ReadonlySet<string>): boolean {
  if (/^(?:his|her|their|its)\b/i.test(before.trim())) {
    return !/\p{Lu}/u.test(before.trim().slice(1));
  }
  const names = (before.match(/\p{Lu}[\p{L}\p{N}]*/gu) ?? []).map((w) => w.toLowerCase());
  return names.length > 0 && names.every((word) => title.has(word));
}

function chapterOf(source: string): number | null {
  const n = /^manga-chapter:(\d+)$/.exec(source)?.[1];
  return n === undefined ? null : Number(n);
}

/** The chapter a reference cites, else the first source it cites. */
function sourceOf(template: WikiTemplate): string | null {
  const args = Object.entries(template.named).map(([key, value]) => `|${key}=${value}`).join('');
  const sources: readonly QrefSource[] = parseQrefs(`{{Qref${args}}}`);
  const chapter = sources.find((s) => chapterOf(s.sourceId) !== null);
  return (chapter ?? sources[0])?.sourceId ?? null;
}

/** Chapters in order; a column or a card after them, since nothing says
 *  which chapter it follows. */
function inOrder(sources: readonly string[]): readonly string[] {
  const at = (source: string): number => chapterOf(source) ?? Number.MAX_SAFE_INTEGER;
  return [...sources].sort((a, b) => at(a) - at(b));
}

/**
 * The source that gives the name in the page's title, or null when no
 * reference settles it. `chapters` are those the character is in.
 */
export function nameReveal(
  title: string,
  wikitext: string,
  chapters: readonly number[],
): NameReveal | null {
  const words = wordsOf(title);
  const full: string[] = [];
  const given: string[] = [];
  const introduced: string[] = [];
  let hidden = false;

  for (const template of parseTemplatesDeep(wikitext)) {
    if (template.name.toLowerCase() !== 'qref') continue;
    const note = cleanValue(template.positional.at(-1) ?? '');
    const says = FULL_NAME.exec(note) ?? NAME_GIVEN.exec(note) ?? INTRODUCED.exec(note);
    if (says === null || NOT_THE_NAME.test(note) || UNDER_ANOTHER_NAME.test(note)) continue;
    const isFull = FULL_NAME.test(note);
    if (!isSubject(note.slice(0, says.index), words)) {
      // « Mr. 3's real name is revealed », on Galdino's page.
      if (isFull) hidden = true;
      continue;
    }
    const source = sourceOf(template);
    if (source === null) continue;
    (isFull ? full : NAME_GIVEN.test(note) ? given : introduced).push(source);
  }

  const last = inOrder(full).at(-1);
  if (last !== undefined) return { by: 'named', source: last };
  // They went by another name first, and which chapter ended it is not
  // told of them by name.
  if (hidden) return null;
  const [named] = inOrder(given);
  if (named !== undefined) return { by: 'named', source: named };
  // Presented is not named in full: Garp is « introduced » in chapter 92
  // and a Monkey D. in chapter 432.
  const [presented] = inOrder(introduced);
  if (presented === undefined || words.size > 1) return null;
  const at = chapterOf(presented);
  if (at === null || chapters.filter((n) => n < at).length > SEEN_BEFORE) return null;
  return { by: 'introduced', source: presented };
}
