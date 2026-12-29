/**
 * A page and an entity as comparable facts, and the three-way
 * comparison between them: what the page said when it was imported
 * (base), what it says now (live), what the corpus holds (stored).
 * Only what Fandom itself changed comes out, so a value a human
 * corrected here is never reported because Fandom still disagrees.
 */
import { canonicalJson, type DecidableEntity, entryValue } from '@onepiece-wiki/schemas';

export type FactSubject =
  | { readonly property: string; }
  | { readonly relation: string; readonly target: string; };

/** Locales a mapper writes (`emit.ts`): never `fr`, a human's work. */
export type SourceLocale = 'en' | 'ja' | 'ja-latn';
export const SOURCE_LOCALES: readonly SourceLocale[] = ['en', 'ja', 'ja-latn'];
export type Texts = Readonly<Partial<Record<SourceLocale, string>>>;

export type Fact = {
  readonly subject: FactSubject;
  /** The value, or its translation key. */
  readonly value: unknown;
  /** The texts behind the key, for a translated value. */
  readonly texts?: Texts;
  /** Every source the entry names, `since` and `source` alike. */
  readonly anchors: readonly string[];
  /** The property holds a list: a later value adds to it. */
  readonly listed: boolean;
};

export type FactChange = {
  readonly subject: FactSubject;
  /**
   * - `added`: the page states a value it did not;
   * - `changed`: it replaced the value we hold, `before`;
   * - `withdrawn`: it no longer states the value we hold, `before`;
   * - `disputed`: it changed, and we hold a third value, `before`.
   */
  readonly how: 'added' | 'changed' | 'withdrawn' | 'disputed';
  readonly before?: Fact;
  readonly after?: Fact;
  /** Set when the value stands and only this locale's text moved. */
  readonly locale?: SourceLocale;
};

type Entry = Readonly<Record<string, unknown>>;

function isEntry(value: unknown): value is Entry {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sourcesOf(entry: Entry): string[] {
  const named = [entry['since'], entry['source']].flat();
  return [...new Set(named.filter((v): v is string => typeof v === 'string'))].sort();
}

function groupKey(subject: FactSubject): string {
  return 'property' in subject
    ? `property:${subject.property}`
    : `relation:${subject.relation}:${subject.target}`;
}

/** An entity's facts, grouped by what they are about. */
export function factsOf(
  entity: DecidableEntity,
  textsOf: (key: string) => Texts,
): ReadonlyMap<string, readonly Fact[]> {
  const groups = new Map<string, Fact[]>();
  const add = (fact: Fact): void => {
    const key = groupKey(fact.subject);
    groups.set(key, [...groups.get(key) ?? [], fact]);
  };
  for (const [property, stored] of Object.entries(entity.properties ?? {})) {
    const listed = Array.isArray(stored);
    for (const raw of listed ? stored as readonly unknown[] : [stored]) {
      const entry = isEntry(raw) ? raw : { value: raw };
      const key = entry['value_key'];
      add({
        subject: { property },
        value: entryValue(entry),
        ...(typeof key === 'string' ? { texts: textsOf(key) } : {}),
        anchors: sourcesOf(entry),
        listed,
      });
    }
  }
  for (const relation of entity.relations ?? []) {
    const qualifiers = (relation as { qualifiers?: unknown; }).qualifiers;
    add({
      subject: { relation: relation.type, target: relation.target },
      value: relation.target,
      anchors: isEntry(qualifiers) ? sourcesOf(qualifiers) : [],
      listed: false,
    });
  }
  return groups;
}

/** Two entries say the same thing: same English text for a translated
 *  value, whose key follows our slug and not the page's. */
function sameValue(a: Fact, b: Fact): boolean {
  if (a.texts?.en !== undefined && b.texts?.en !== undefined) return a.texts.en === b.texts.en;
  return canonicalJson(a.value) === canonicalJson(b.value);
}

function sameAnchors(a: Fact, b: Fact): boolean {
  return a.anchors.join() === b.anchors.join();
}

function same(a: Fact, b: Fact): boolean {
  return sameValue(a, b) && sameAnchors(a, b);
}

/** `a` says all that `b` says: its value, and every source it names. */
function covers(a: Fact, b: Fact): boolean {
  return sameValue(a, b) && b.anchors.every((anchor) => a.anchors.includes(anchor));
}

function without(from: readonly Fact[], others: readonly Fact[]): Fact[] {
  return from.filter((fact) => !others.some((other) => same(fact, other)));
}

/** The base entry a live one replaced: the same value under another
 *  date, else another value under the same date. A translated value
 *  shares its date with its siblings (every name given at a debut), so
 *  it takes the second path only when one entry left and one came. */
function replaced(after: Fact, gone: readonly Fact[], came: number): Fact | undefined {
  const redated = gone.find((g) => sameValue(g, after));
  if (redated !== undefined) return redated;
  const only = gone.length === 1 && came === 1;
  if (!after.listed) return gone[0];
  return gone.find((g) => sameAnchors(g, after) && (after.texts === undefined || only));
}

/** What we hold that the new value argues with: the same value under
 *  another date, or the one value of a property that holds one. */
function rival(after: Fact, stored: readonly Fact[]): Fact | undefined {
  return stored.find((s) => sameValue(s, after))
    ?? (after.listed ? undefined : stored[0]);
}

function textChanges(
  base: readonly Fact[],
  live: readonly Fact[],
  stored: readonly Fact[],
): FactChange[] {
  const out: FactChange[] = [];
  for (const after of live) {
    const was = base.find((b) => same(b, after));
    const held = stored.find((s) => sameValue(s, after));
    if (after.texts === undefined || was === undefined || held === undefined) continue;
    for (const locale of SOURCE_LOCALES) {
      const text = after.texts[locale];
      if (text === undefined || text === was.texts?.[locale] || text === held.texts?.[locale]) {
        continue;
      }
      const ours = held.texts?.[locale];
      const how = ours === undefined ? 'added' : ours === was.texts?.[locale]
        ? 'changed'
        : 'disputed';
      out.push({ subject: after.subject, how, before: held, after, locale });
    }
  }
  return out;
}

function compareGroup(
  base: readonly Fact[],
  live: readonly Fact[],
  stored: readonly Fact[],
): FactChange[] {
  const came = without(live, base);
  const gone = without(base, live);
  const out: FactChange[] = textChanges(base, live, stored);
  const explained = new Set<Fact>();
  let grew = false;
  for (const after of came) {
    const { subject } = after;
    const was = replaced(after, gone.filter((g) => !explained.has(g)), came.length);
    if (was === undefined) grew = true;
    else explained.add(was);
    if (stored.some((s) => covers(s, after))) continue;
    const held = was === undefined ? undefined : stored.find((s) => same(s, was));
    if (held !== undefined) {
      out.push({ subject, how: 'changed', before: held, after });
      continue;
    }
    const other = rival(after, stored);
    if (other === undefined) out.push({ subject, how: 'added', after });
    else {
      const how = covers(after, other) ? 'changed' : 'disputed';
      out.push({ subject, how, before: other, after });
    }
  }
  // An infobox shows the current state: when a list gained a value, the
  // one it stopped showing became history, it was not withdrawn.
  if (grew) return out;
  for (const was of gone) {
    const held = stored.find((s) => same(s, was));
    if (explained.has(was) || held === undefined) continue;
    out.push({ subject: was.subject, how: 'withdrawn', before: held });
  }
  return out;
}

export type FactGroups = ReturnType<typeof factsOf>;

/** What the page changed since it was imported and we do not hold yet. */
export function compareFacts(
  base: FactGroups,
  live: FactGroups,
  stored: FactGroups,
): readonly FactChange[] {
  const keys = new Set([...base.keys(), ...live.keys()]);
  return [...keys].flatMap((key) =>
    compareGroup(base.get(key) ?? [], live.get(key) ?? [], stored.get(key) ?? [])
  );
}
