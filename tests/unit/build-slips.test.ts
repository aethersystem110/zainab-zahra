import { describe, expect, it } from 'vitest';
import { slipIn } from '../../scripts/lib/slips.ts';

const SLIPS: readonly (readonly [name: string, json: string, said: string])[] = [
  ['curly quotes', '{\n  “title”: “Blue garden”\n}', 'Line 2 has the quote “ where only " works.'],
  ['single quotes', "{ 'title': 'Blue garden' }", 'Line 1 has the quote \' where only " works.'],
  ['a curly quote at the start only', '{\n  "title": “Blue garden"\n}', 'Line 2 has the quote “ where only " works.'],
  ['a curly quote at the end only', '{ "title": "Blue garden” }', 'The text that starts in line 1 has no " at its end. A text cannot go on in the next line.'],
  ['a forgotten quote', '{\n  "title": "Blue garden,\n  "date": "2026"\n}', 'The text that starts in line 2 has no " at its end. A text cannot go on in the next line.'],
  ['a text in two lines', '{\n  "note": "One.\nTwo."\n}', 'The text that starts in line 2 has no " at its end. A text cannot go on in the next line.'],
  ['a comma after the last field', '{\n  "title": "Blue garden",\n  "date": "2026",\n}', 'Take away the comma in line 3, because only } follows.'],
  ['a comma after the last name', '{ "order": ["one", "two",] }', 'Take away the comma in line 1, because only ] follows.'],
  ['a comma after everything', '{ "title": "x" },\n', 'Take away the comma in line 1, because nothing follows.'],
  ['no comma between fields', '{\n  "title": "Blue garden"\n  "date": "2026"\n}', 'A comma is missing before "date" in line 3.'],
  ['no comma between names', '{ "order": ["one" "two"] }', 'A comma is missing before "two" in line 1.'],
  ['no comma after a group', '{\n  "size": { "width": 1 }\n  "note": "x"\n}', 'A comma is missing before "note" in line 3.'],
  ['no comma after a number', '[1 {}]', 'A comma is missing before { in line 1.'],
  ['no colon', '{\n  "title": "x", "date" "2026"\n}', 'A colon is missing after "date" in line 2.'],
  ['a name without quotes', '{ title: "Blue garden" }', 'Line 1 has words without quotes: title.'],
  ['a value without quotes', '{\n  "kind": abstract\n}', 'Line 2 has words without quotes: abstract.'],
  ['words after a number', '{ "date": 2026 or so }', 'Line 1 has words without quotes: or so.'],
  ['no bracket at the end', '{\n  "size": { "width": 1 }\n', 'The closing } is missing at the end.'],
  ['no bracket after a list', '{ "order": ["one"', 'The closing ] is missing at the end.'],
  ['an empty file', ' \n', 'The file is empty.'],
  ['a formatted text', '{\\rtf1\\ansi\\ansicpg1252 \\{ "title": "x" \\}}', 'This is a formatted text. Save it as plain text, in TextEdit with Format, Make Plain Text.'],
];

describe('slipIn', () => {
  it.each(SLIPS)('says what to do about %s', (_, json, said) => {
    expect(() => JSON.parse(json) as unknown).toThrow();
    expect(slipIn(json)).toBe(said);
  });

  it('names the first of several', () => {
    expect(slipIn('{\n  "a": 1,\n  "b": 2\n  "c": [3,]\n}')).toBe('A comma is missing before "c" in line 4.');
    expect(slipIn('{\r\n  "a": [3,]\r\n  "b": “2”\r\n}')).toBe('Take away the comma in line 2, because only ] follows.');
  });

  it('is not misled by what stands in the texts', () => {
    const odd = { note: 'She said “blue,” [and] {left,} "at once" \\', 'a: b, c': ['x,]', '}', '“', '\n', 'true false'], n: [-1.5e3, true, null, {}] };
    for (const space of [0, 2]) expect(slipIn(JSON.stringify(odd, null, space))).toBeNull();
  });

  it('says nothing about a slip it does not know', () => {
    for (const json of ['{ "a": 1,, "b": 2 }', '{ "zoom": .5 }', '}', '{}{}']) {
      expect(() => JSON.parse(json) as unknown).toThrow();
      expect([json, slipIn(json)]).toEqual([json, null]);
    }
  });
});
