import { describe, expect, it } from 'vitest';
import { captionRoom, folioAt, frameOf, halvesFor, placeWords, wordsOf } from '../../src/core/layout.ts';
import {
  allFinite, failing, FRAMES, LAPTOP, liesIn, overlap, STACKED, SCRIPTS, SHEET, WIDE, windowOf, writtenWords,
} from './core.fixture.ts';

const FOOT = 128;

describe.each(SCRIPTS)('her name in %s', (script) => {
  it('stays inside every window', () => {
    expect(failing(FRAMES, (f) => {
      const words = writtenWords(script, f);
      return allFinite(words) && words.every((w) => liesIn(w, windowOf(f)));
    })).toEqual([]);
  });

  it('never touches the front folio, nor the other word', () => {
    expect(failing(FRAMES, (f) => {
      const [a, b] = writtenWords(script, f) as [ReturnType<typeof windowOf>, ReturnType<typeof windowOf>];
      return !overlap(a, f.folio) && !overlap(b, f.folio) && !overlap(a, b);
    })).toEqual([]);
  });

  it('never touches the strips of the folios behind', () => {
    expect(failing(FRAMES, (f) => {
      const words = writtenWords(script, f);
      return [1, 2, 3, 4, 5].every((depth) => words.every((w) => !overlap(w, folioAt(depth, f))));
    })).toEqual([]);
  });

  it('stands on both sides of the folio on wide windows, and above and below it on phones', () => {
    for (const f of WIDE) {
      const [a, b] = writtenWords(script, f);
      expect(a!.x + a!.w <= f.folio.x && b!.x >= f.folio.x + f.folio.w).toBe(true);
    }
    for (const f of STACKED) {
      const [a, b] = writtenWords(script, f);
      expect(a!.y + a!.h <= f.folio.y && b!.y >= f.folio.y + f.folio.h).toBe(true);
    }
  });

  it('leaves the last 128 pixels of a phone to the text', () => {
    expect(failing(STACKED, (f) => writtenWords(script, f).every((w) => w.y + w.h <= f.vh - FOOT + 0.001))).toEqual([]);
  });

  it('leaves the place of the title at the bottom of a wide window', () => {
    expect(failing(WIDE, (f) => writtenWords(script, f).every((w) => w.y + w.h <= f.vh - captionRoom(f) + 0.001))).toEqual([]);
  });

  it('is large: a word is at least a third as wide as its place beside the folio', () => {
    const roomy = WIDE.filter((f) => f.vw < f.vh * 2);
    expect(failing(roomy, (f) => writtenWords(script, f).every((w) => w.w >= f.folio.x / 3))).toEqual([]);
  });
});

describe('the order of the two words', () => {
  it('follows the direction of reading', () => {
    expect(wordsOf('latin')).toEqual(['zainab', 'zahra']);
    expect(wordsOf('urdu')).toEqual(['zahraUrdu', 'zainabUrdu']);
    const upright = frameOf(390, 844);
    const cells = (urdu: 'latin' | 'urdu', f: typeof upright) => placeWords(SHEET, urdu, f).map((w) => w.cell);
    expect(cells('urdu', LAPTOP)).toEqual([SHEET.words.zahraUrdu.cell, SHEET.words.zainabUrdu.cell]);
    expect(cells('urdu', upright)).toEqual([SHEET.words.zainabUrdu.cell, SHEET.words.zahraUrdu.cell]);
    expect(cells('latin', upright)).toEqual([SHEET.words.zainab.cell, SHEET.words.zahra.cell]);
  });

  it('keeps each word on the same half of its picture on a phone and on a wide window', () => {
    for (const script of SCRIPTS) {
      const found = [LAPTOP, frameOf(390, 844)].map((f) => {
        const halves = halvesFor(script, f);
        return Object.fromEntries(placeWords(SHEET, script, f).map((w, i) => [String(w.cell), halves[i]]));
      });
      expect(found[0]).toEqual(found[1]);
    }
  });
});
