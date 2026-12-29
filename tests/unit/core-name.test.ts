import { describe, expect, it } from 'vitest';
import {
  aboutAt, edgeOf, folioAt, frameOf, headOf, openedPainting, openedPicture, paintingAt, placeOfClose, topOfDabs, type Frame,
} from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { nameAt, placeOfName, wordsOf } from '../../src/core/name.ts';
import type { Script } from '../../src/core/types.ts';
import {
  allFinite, ASPECTS, failing, FRAMES, freeIn, liesIn, nameOf, NOTCHED, overlap, pieceOf, SCRIPTS, SHEET, SHORT, TEXTS, writtenName,
} from './core.fixture.ts';

const ALL = [...FRAMES, ...NOTCHED];
/** In a window as small as a stamp the words beside an opened painting take all there is. */
const USABLE = ALL.filter((f) => f.stacked || f.vw >= 640);
const USUAL = 8.5 / 6.5;

/** Both words together. */
const nameIn = (script: Script, f: Frame): Rect => {
  const [a, b] = writtenName(script, f);
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

describe.each(SCRIPTS)('her name, in %s', (script) => {
  it('stands whole at the upper right of every window, in line with the words at the lower right', () => {
    expect(failing(ALL, (f) => {
      const name = nameIn(script, f);
      return allFinite(name) && liesIn(name, freeIn(f)) && Math.abs(f.vw - f.safe.right - edgeOf(f.vw) - name.x - name.w) < 0.01
        && name.y + name.h <= f.safe.top + 100;
    })).toEqual([]);
  });

  it('is not large: a small part of a desk, and less than half as wide as a phone', () => {
    for (const [vw, vh] of [[1280, 720], [1440, 900], [1512, 860], [1920, 1080], [2560, 1300]] as const) {
      const f = frameOf(vw, vh);
      expect(nameIn(script, f).w / vw, nameOf(f)).toBeLessThan(0.17);
      expect(nameIn(script, f).w, nameOf(f)).toBeLessThan(paintingAt(f, USUAL).w * 0.45);
    }
    for (const [vw, vh] of [[375, 667], [390, 844], [430, 932]] as const) expect(nameIn(script, frameOf(vw, vh)).w / vw).toBeLessThan(0.42);
  });

  it('can still be read', () => {
    // also in a small window that is hardly wider than high
    const small = [[490, 470], [505, 470], [450, 417], [540, 480], [600, 530]].map(([vw, vh]) => frameOf(vw!, vh!));
    expect(failing([...ALL, ...small], (f) => nameIn(script, f).w >= (script === 'latin' ? 95 : 68) && nameIn(script, f).h >= 12)).toEqual([]);
    for (const [vw, vh] of [[375, 667], [390, 844], [1280, 720], [1512, 900]] as const) expect(nameIn(script, frameOf(vw, vh)).w).toBeGreaterThan(95);
  });

  it('stands on one line, its words apart and in the direction of reading', () => {
    expect(failing(ALL, (f) => {
      const [left, right] = writtenName(script, f);
      return left.x + left.w < right.x && right.x - left.x - left.w < left.w && Math.abs(left.y + left.h / 2 - right.y - right.h / 2) < left.h / 2;
    })).toEqual([]);
    const cells = nameAt(SHEET, script, frameOf(1440, 900)).map(({ cell }) => cell);
    expect(cells).toEqual(script === 'latin' ? [SHEET.words.zainab.cell, SHEET.words.zahra.cell] : [SHEET.words.zahraUrdu.cell, SHEET.words.zainabUrdu.cell]);
  });

  it('touches neither the painting in front nor the folios behind it, whichever way a painting lies', () => {
    expect(failing(ALL, (f) => {
      const name = nameIn(script, f);
      return ASPECTS.every((aspect) => !overlap(name, paintingAt(f, aspect))) && [0, 0.5, 1, 1.5, 2, 3, 4, 5].every((depth) => !overlap(name, folioAt(depth, f)));
    })).toEqual([]);
  });

  it('touches no opened painting and none of its ruled lines', () => {
    expect(failing(USABLE, (f) => ASPECTS.every((aspect) => {
      const { x, y, w, h } = openedPainting(pieceOf(aspect, SHORT), f);
      return !overlap(nameIn(script, f), { x: x - 3, y: y - 3, w: w + 6, h: h + 6 });
    }))).toEqual([]);
    expect(failing(ALL, (f) => ASPECTS.every((aspect) => !overlap(nameIn(script, f), openedPicture(pieceOf(aspect, SHORT), f))))).toEqual([]);
  });

  it('leaves the text about her alone, however long that is', () => {
    expect(failing(ALL, (f) => TEXTS.every((text) => !overlap(nameIn(script, f), aboutAt(f, text))))).toEqual([]);
  });

  it('has the dabs of an opened painting below it, or none where there is no room for them', () => {
    const low = [1, 1.3, 1.5, 2].flatMap((text) => [256, 300, 330, 390, 420, 520, 620, 900].flatMap((vh) => [844, 1366, 1920].map((vw) => frameOf(vw, vh, undefined, text))));
    expect(failing([...ALL, ...low].filter((f) => !f.stacked), (f) => [3, 4, 5, 6].every((count) => {
      const top = topOfDabs(f, count);
      return top === null || top >= nameIn(script, f).y + nameIn(script, f).h + 4;
    }))).toEqual([]);
    for (const [vw, vh] of [[844, 390], [667, 375], [568, 320], [1280, 720], [1512, 900]] as const) expect(topOfDabs(frameOf(vw, vh), 5)).not.toBeNull();
  });

  it('leaves the button that closes a painting its place on the other side', () => {
    expect(failing(ALL, (f) => {
      const { x, y } = placeOfClose(f);
      return nameIn(script, f).x > x + 48 && Math.abs(nameIn(script, f).y + nameIn(script, f).h / 2 - y) < 3;
    })).toEqual([]);
  });

  it('keeps to the line at the top of a phone', () => {
    expect(failing(ALL.filter((f) => f.stacked), (f) => nameIn(script, f).y + nameIn(script, f).h <= headOf(f))).toEqual([]);
  });

  it('grows with the text of someone who reads larger, and still fits', () => {
    for (const [vw, vh] of [[390, 844], [820, 1180], [1512, 900]] as const) {
      const [usual, large] = [frameOf(vw, vh), frameOf(vw, vh, undefined, 1.3)];
      expect(nameIn(script, large).w).toBeGreaterThanOrEqual(nameIn(script, usual).w);
      expect(ASPECTS.every((aspect) => !overlap(nameIn(script, large), openedPainting(pieceOf(aspect, SHORT), large)))).toBe(true);
    }
  });
});

it('her name does not move when it changes from one script to the other', () => {
  for (const f of ALL) {
    const [latin, urdu] = SCRIPTS.map((script) => nameIn(script, f)) as [Rect, Rect];
    expect(Math.abs(latin.x + latin.w - urdu.x - urdu.w), nameOf(f)).toBeLessThan(0.01);
    expect(Math.abs(latin.y + latin.h / 2 - urdu.y - urdu.h / 2), nameOf(f)).toBeLessThan(1);
  }
});

it('the link on her name covers both words and is high enough for a finger', () => {
  for (const script of SCRIPTS) {
    expect(failing(ALL, (f) => {
      const link = placeOfName(SHEET, script, f);
      return link.h >= 44 && writtenName(script, f).every((word) => liesIn(word, link));
    })).toEqual([]);
  }
});

it('Urdu runs from right to left', () => {
  expect(wordsOf('latin')).toEqual(['zainab', 'zahra']);
  expect(wordsOf('urdu')).toEqual(['zahraUrdu', 'zainabUrdu']);
});
