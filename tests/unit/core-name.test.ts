import { describe, expect, it } from 'vitest';
import {
  aboutAt, captionRoom, edgeOf, folioAt, frameOf, lineOf, openedPainting, openedPicture, paintingAt, type Frame,
} from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { cornerPlace, halvesFor, nameAt, nameInCorner, placeWords, GAP, wordsOf } from '../../src/core/name.ts';
import type { Script } from '../../src/core/types.ts';
import {
  allFinite, ASPECTS, failing, FRAMES, freeIn, LAPTOP, liesIn, NOTCHED, overlap, pieceOf, SCRIPTS, SHEET, SHORT, STACKED, TEXTS,
  WIDE, windowOf, writtenAround, writtenWords,
} from './core.fixture.ts';

const FOOT = 128;
const UPRIGHT = frameOf(390, 844);

type Words = readonly [Rect, Rect];

/** The windows, by name, in which something does not hold for one of the pictures. */
const wrong = (frames: readonly Frame[], script: Script, holds: (words: Words, f: Frame, aspect: number) => boolean): readonly string[] =>
  failing(frames, (f) => ASPECTS.every((aspect) => holds(writtenWords(script, f, aspect), f, aspect)));

describe.each(SCRIPTS)('her name beside the deck, in %s', (script) => {
  it('stays inside every window', () => {
    expect(wrong(FRAMES, script, (words, f) => allFinite(words) && words.every((w) => liesIn(w, windowOf(f))))).toEqual([]);
  });

  it('begins and ends where the text does on wide windows', () => {
    expect(wrong(WIDE, script, ([l, r], { vw }) => l.x >= edgeOf(vw) - 0.001 && r.x + r.w <= vw - edgeOf(vw) + 0.001)).toEqual([]);
  });

  it('stands on both sides of the painting on wide windows, a little way off the frame, and nothing of it is covered', () => {
    expect(wrong(WIDE, script, ([l, r], f, aspect) => {
      const painting = paintingAt(f, aspect);
      const gap = GAP * lineOf(f);
      return Math.abs(painting.x - l.x - l.w - gap) < 0.001 && Math.abs(r.x - painting.x - painting.w - gap) < 0.001;
    })).toEqual([]);
  });

  it('never touches the folios behind', () => {
    // of a folio behind one sees what lies above the painting in front
    const stripOf = (depth: number, f: Frame, aspect: number): Rect => {
      const folio = folioAt(depth, f);
      return { ...folio, h: paintingAt(f, aspect).y - folio.y };
    };
    expect(wrong(WIDE, script, (words, f, aspect) =>
      [1, 2, 3, 4, 5].every((depth) => words.every((w) => !overlap(w, stripOf(depth, f, aspect)))))).toEqual([]);
    expect(wrong(STACKED, script, ([above], f) => [1, 2, 3, 4, 5].every((depth) => !overlap(above, folioAt(depth, f))))).toEqual([]);
  });

  it('stands above the pile and right under the painting on phones', () => {
    expect(wrong(STACKED, script, ([above, below], f, aspect) => {
      const painting = paintingAt(f, aspect);
      const gap = below.y - painting.y - painting.h;
      return above.y + above.h < painting.y && gap > 0 && gap < 0.03 * f.vh;
    })).toEqual([]);
  });

  it('leaves the last 128 pixels of a phone to the text', () => {
    expect(wrong(STACKED, script, (words, f) => words.every((w) => w.y + w.h <= f.vh - FOOT + 0.001))).toEqual([]);
  });

  it('leaves the place of the title at the bottom of a wide window', () => {
    expect(wrong(WIDE, script, (words, f) => words.every((w) => w.y + w.h <= f.vh - captionRoom(f) + 0.001))).toEqual([]);
  });

  it('never turns inside out, however low and wide the painting and small the window', () => {
    const odd = [frameOf(608, 570, { top: 0, right: 47, bottom: 0, left: 47 }), frameOf(640, 560), frameOf(700, 480, { top: 20, right: 30, bottom: 30, left: 30 })];
    for (const f of [...odd, ...FRAMES, ...NOTCHED]) for (const aspect of [0.3, ...ASPECTS]) {
      for (const w of writtenWords(script, f, aspect)) expect(w.w, `${f.vw} x ${f.vh} at ${aspect}`).toBeGreaterThan(8);
    }
  });

  it('is quiet: on a desk a word is hardly more than half as wide as the painting it stands beside, and can still be read', () => {
    for (const [vw, vh] of [[1280, 720], [1440, 900], [1512, 860], [1920, 1080], [2560, 1300]] as const) {
      const f = frameOf(vw, vh);
      for (const w of writtenWords(script, f, 8.5 / 6.5)) {
        expect(w.w / paintingAt(f, 8.5 / 6.5).w, `${vw} x ${vh}`).toBeLessThan(0.58);
        expect(w.w, `${vw} x ${vh}`).toBeGreaterThan(120);
      }
    }
  });
});

describe.each(SCRIPTS)('her name in the corner, in %s', (script) => {
  const cornerOf = (f: Frame): Words => writtenWords(script, f, 1.25, 1);

  it('stands small in the upper left corner, both words whole and apart', () => {
    expect(failing(FRAMES, (f) => {
      const [a, b] = cornerOf(f);
      return [a, b].every((w) => liesIn(w, windowOf(f)) && w.x >= edgeOf(f.vw) - 0.001 && w.y + w.h < f.vh * 0.45) && !overlap(a, b);
    })).toEqual([]);
  });

  it('leaves the opened painting and the button on the other side alone', () => {
    const usual = FRAMES.filter((f) => f.vw >= 640 || f.stacked);
    expect(failing(usual, (f) => ASPECTS.every((aspect) =>
      cornerOf(f).every((w) => !overlap(w, openedPicture(pieceOf(aspect, SHORT), f)) && w.x + w.w < f.vw - 90)))).toEqual([]);
  });

  it('is still large enough to be read, and to be hit with a finger', () => {
    expect(failing(FRAMES, (f) => {
      const [a, b] = cornerOf(f);
      const [w, h] = [Math.max(a.x + a.w, b.x + b.w) - Math.min(a.x, b.x), Math.max(a.y + a.h, b.y + b.h) - Math.min(a.y, b.y)];
      return w >= 90 && h >= 21;
    })).toEqual([]);
  });

  it('is on its way there and back without its words running into each other', () => {
    const steps = Array.from({ length: 41 }, (_, i) => i / 40);
    expect(wrong(FRAMES, script, (_, f, aspect) =>
      steps.every((corner) => !overlap(...writtenWords(script, f, aspect, corner))))).toEqual([]);
  });

  it('begins the way where it stands at the deck and ends in the corner', () => {
    for (const f of [LAPTOP, UPRIGHT]) {
      expect(placeWords(SHEET, script, f, paintingAt(f, 1.25), 0)).toEqual(nameAt(SHEET, script, f, paintingAt(f, 1.25)));
      expect(placeWords(SHEET, script, f, paintingAt(f, 1.25), 1)).toEqual(nameInCorner(SHEET, script, f));
    }
  });
});

describe.each(SCRIPTS)('her name around the text about her, in %s', (script) => {
  const around = (frames: readonly Frame[], holds: (words: Words, back: Rect, f: Frame, crowded: boolean) => boolean): readonly string[] =>
    failing(frames, (f) => TEXTS.every((text) => {
      const { back, front, crowded } = aboutAt(f, text);
      return holds(writtenAround(script, f, front, crowded ? 1 : 0), back, f, crowded);
    }));

  it('is whole and in sight on every phone', () => {
    expect(around(STACKED, (words, back, f) => words.every((w) => liesIn(w, windowOf(f)) && !overlap(w, back)))).toEqual([]);
  });

  it('stays inside a wide window and shows most of both words', () => {
    expect(around(WIDE, (words, back, f) => words.every((w) => {
      const hidden = Math.max(0, Math.min(w.x + w.w, back.x + back.w) - Math.max(w.x, back.x));
      return liesIn(w, windowOf(f)) && hidden < w.w * 0.3;
    }))).toEqual([]);
  });

  it('does not touch the text where it stands in the corner', () => {
    expect(around(WIDE, (words, back, _, crowded) => !crowded || words.every((w) => !overlap(w, back)))).toEqual([]);
  });
});

describe.each(SCRIPTS)('her name where the camera or a bar covers a part of the window, in %s', (script) => {
  it('is whole and in sight beside the deck, with the same margin on both sides', () => {
    expect(wrong(NOTCHED, script, (words, f) => words.every((w) => liesIn(w, freeIn(f))))).toEqual([]);
    const beside = NOTCHED.filter((f) => !f.stacked);
    expect(wrong(beside, script, ([left, right], { vw, safe }) => {
      const margin = edgeOf(vw) + Math.max(safe.left, safe.right) - 0.001;
      return left.x >= margin && vw - right.x - right.w >= margin;
    })).toEqual([]);
  });

  it('is whole and in sight in the corner, clear of the opened painting', () => {
    expect(failing(NOTCHED, (f) => ASPECTS.every((aspect) =>
      writtenWords(script, f, aspect, 1).every((w) => liesIn(w, freeIn(f)) && !overlap(w, openedPicture(pieceOf(aspect, SHORT), f)))))).toEqual([]);
  });

  it('leaves the words at the bottom their place above the bar', () => {
    expect(wrong(NOTCHED, script, (words, f) => {
      const foot = f.stacked ? FOOT + f.safe.bottom : captionRoom(f);
      return words.every((w) => w.y + w.h <= f.vh - foot + 0.001);
    })).toEqual([]);
  });
});

describe('her name in the corner', () => {
  it('is never touched by the ruled lines of the opened painting', () => {
    const usable = [...FRAMES, ...NOTCHED].filter((f) => f.stacked || f.vw >= 640);
    for (const script of SCRIPTS) {
      expect(failing(usable, (f) => ASPECTS.every((aspect) => {
        const { x, y, w, h } = openedPainting(pieceOf(aspect, SHORT), f);
        const around: Rect = { x: x - 3, y: y - 3, w: w + 6, h: h + 6 };
        return nameInCorner(SHEET, script, f).every(({ written }) => !overlap(written, around));
      }))).toEqual([]);
    }
  });
});

describe('the link on her name in the corner', () => {
  it('covers both words and is high enough for a finger', () => {
    for (const script of SCRIPTS) {
      expect(failing(FRAMES, (f) => {
        const link = cornerPlace(SHEET, script, f);
        return link.h >= 44 && nameInCorner(SHEET, script, f).every(({ written }) => liesIn(written, link));
      })).toEqual([]);
    }
  });
});

describe('the order of the two words', () => {
  it('follows the direction of reading', () => {
    expect(wordsOf('latin')).toEqual(['zainab', 'zahra']);
    expect(wordsOf('urdu')).toEqual(['zahraUrdu', 'zainabUrdu']);
    const cells = (script: Script, f: Frame) => nameAt(SHEET, script, f, paintingAt(f, 1.25)).map((w) => w.cell);
    expect(cells('urdu', LAPTOP)).toEqual([SHEET.words.zahraUrdu.cell, SHEET.words.zainabUrdu.cell]);
    expect(cells('urdu', UPRIGHT)).toEqual([SHEET.words.zainabUrdu.cell, SHEET.words.zahraUrdu.cell]);
    expect(cells('latin', UPRIGHT)).toEqual([SHEET.words.zainab.cell, SHEET.words.zahra.cell]);
  });

  it('is kept in the corner, where Urdu runs from right to left as well', () => {
    const cells = (script: Script, f: Frame) => nameInCorner(SHEET, script, f).map((w) => w.cell);
    for (const f of [LAPTOP, UPRIGHT]) {
      for (const script of SCRIPTS) expect(cells(script, f)).toEqual(nameAt(SHEET, script, f, paintingAt(f, 1.25)).map((w) => w.cell));
      const words = nameInCorner(SHEET, 'urdu', f);
      const at = (id: 'zainabUrdu' | 'zahraUrdu'): number => words.find((w) => String(w.cell) === String(SHEET.words[id].cell))!.rect.x;
      expect(at('zainabUrdu')).toBeGreaterThan(at('zahraUrdu'));
    }
  });

  it('keeps each word on the same half of its picture on a phone and on a wide window', () => {
    for (const script of SCRIPTS) {
      const found = [LAPTOP, UPRIGHT].map((f) => {
        const halves = halvesFor(script, f);
        return Object.fromEntries(nameAt(SHEET, script, f, paintingAt(f, 1.25)).map((w, i) => [String(w.cell), halves[i]]));
      });
      expect(found[0]).toEqual(found[1]);
    }
  });
});
