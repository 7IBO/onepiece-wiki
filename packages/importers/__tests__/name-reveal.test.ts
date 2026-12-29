import { describe, expect, it } from 'bun:test';
import { nameReveal } from '../src/fandom/name-reveal.ts';

const note = (chapter: number, says: string): string =>
  `{{Qref|name=r${chapter}|chap=${chapter}|${says}}}`;
const at = (chapter: number, by: 'named' | 'hint' = 'named'): unknown => ({
  by,
  source: `manga-chapter:${chapter}`,
});

describe('nameReveal', () => {
  it('takes the chapter a reference gives the name in', () => {
    expect(nameReveal('Napoleon', note(853, "Napoleon's name is revealed."))).toEqual(
      at(853),
    );
    expect(nameReveal('Heat', note(9, 'His name is revealed.'))).toEqual(at(9));
  });

  it('waits for the full name when the page is titled by it', () => {
    const page = note(498, "Law's name is given.") + note(763, "Law's full name is revealed.");
    expect(nameReveal('Trafalgar D. Water Law', page)).toEqual(at(763));
  });

  it('takes the first of several plain mentions of the name', () => {
    const page = note(40, "Rampo's name is mentioned again.") + note(12, "Rampo's name is given.");
    expect(nameReveal('Rampo', page)).toEqual(at(12));
  });

  it('answers null where they went by another name first', () => {
    const page = note(117, 'Galdino is introduced.')
      + note(532, "Mr. 3's real name is revealed.");
    expect(nameReveal('Galdino', page)).toBeNull();
  });

  it('leaves out the name of something else', () => {
    for (
      const says of [
        "The origin of Kid's name is revealed.",
        "Kid's ship's name is revealed.",
        "The full name of Kid's fruit is revealed.",
        "Someone Else's name is revealed.",
        'The Kid Family is introduced.',
        'Kid is named after a bird.',
        "Kid's name is not revealed.",
        "Kid's name isn't revealed.",
        "Kid reveals Law's true name.",
        "His brother's name is revealed.",
        "Kid's brother's name is revealed.",
        'Kid is introduced, but his name is unknown.',
      ]
    ) expect([says, nameReveal('Kid', note(5, says))]).toEqual([says, null]);
  });

  it('gives a presentation, or part of the name, as a hint only', () => {
    expect(nameReveal('Smoker', note(98, 'Smoker is introduced.'))).toEqual(at(98, 'hint'));
    expect(nameReveal('Polo Marco', note(594, "Marco's name is mentioned."))).toEqual(
      at(594, 'hint'),
    );
  });

  it('dates nothing when a full name is given where we cannot say', () => {
    const page = note(12, "Hocker's name is given.")
      + "{{Qref|data=blue|Hocker's real name is revealed.}}";
    expect(nameReveal('Hocker', page)).toBeNull();
    const told = note(594, "Marco's name is mentioned.")
      + "{{Qref|sbs=115|Oda confirms Marco's full name.}}";
    expect(nameReveal('Polo Marco', told)).toBeNull();
  });

  it('dates nothing by a source it cannot name, or by the prologue', () => {
    expect(nameReveal('Erik', "{{Qref|data=blue|Erik's name is revealed.}}")).toBeNull();
    expect(nameReveal('Indigo', note(0, "Indigo's name is revealed."))).toBeNull();
  });

  it('gives a column when no chapter names them, and a chapter first', () => {
    const column = "{{Qref|sbs=58|Izou's name is revealed.}}";
    expect(nameReveal('Izou', column)).toEqual({ by: 'named', source: 'sbs:volume-58' });
    expect(nameReveal('Izou', column + note(600, "Izou's name is given."))).toEqual(at(600));
  });

  it('answers null for a page that says nothing', () => {
    expect(nameReveal('Tashigi', note(96, 'Debut.'))).toBeNull();
  });
});
