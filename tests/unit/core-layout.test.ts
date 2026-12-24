import { describe, expect, it } from 'vitest';
import {
  aboutCoversName, backOfFolio, crowdsText, DEPTH, fadeAt, FOLIO, folioAt, frameOf, openedPicture, pictureOn, type Frame,
} from '../../src/core/layout.ts';
import {
  allFinite, ASPECTS, failing, FRAMES, liesIn, overlap, STACKED, SCRIPTS, WIDE, windowOf, writtenWords,
} from './core.fixture.ts';

/** On a narrow window the text stands in the last pixels at the bottom. */
const FOOT = 128;

const everyAspect = (holds: (aspect: number) => boolean): boolean => ASPECTS.every(holds);

describe('the front folio', () => {
  it('lies in the middle of every window, whole and in its one shape', () => {
    expect(failing(FRAMES, (f) => allFinite(f) && liesIn(f.folio, windowOf(f)))).toEqual([]);
    for (const { folio, vw } of FRAMES) {
      expect(folio.x * 2 + folio.w).toBeCloseTo(vw, 6);
      expect(folio.w / folio.h).toBeCloseTo(FOLIO, 9);
    }
  });

  it('leaves the text its place on a phone', () => {
    expect(failing(STACKED, (f) => f.folio.y + f.folio.h <= f.vh - FOOT)).toEqual([]);
  });

  it('keeps every picture inside its paper and true to its proportions', () => {
    for (const f of FRAMES) {
      for (const aspect of ASPECTS) {
        const picture = pictureOn(f.folio, aspect);
        expect(liesIn(picture, f.folio)).toBe(true);
        expect(picture.h / picture.w).toBeCloseTo(aspect, 9);
      }
    }
  });
});

describe('the folios behind', () => {
  const depths = Array.from({ length: 58 }, (_, i) => i / 10);

  it('show a strip each: the deeper, the higher, the smaller, and never out of the window', () => {
    for (const f of FRAMES) {
      const folios = depths.map((d) => folioAt(d, f));
      folios.slice(1).forEach((folio, i) => {
        const before = folios[i]!;
        expect(folio.y).toBeLessThan(before.y);
        expect(folio.w).toBeLessThan(before.w);
        expect(folio.y + folio.h).toBeLessThan(before.y + before.h);
      });
      expect(folios.at(-1)!.y).toBeGreaterThan(0);
    }
  });

  it('have faded out where they end and are whole in front', () => {
    expect([fadeAt(-1), fadeAt(0), fadeAt(DEPTH), fadeAt(DEPTH + 3)]).toEqual([1, 1, 0, 0]);
  });

  it('lie under the front one when the deck is squared up', () => {
    for (const f of FRAMES) for (const d of depths) expect(liesIn(folioAt(d, f, 0), f.folio)).toBe(true);
  });
});

describe('a turned folio', () => {
  it('falls all the way, without stopping, until it is out of the window', () => {
    for (const f of FRAMES) {
      const way = Array.from({ length: 28 }, (_, i) => folioAt(-i / 20, f).y);
      way.slice(1).forEach((y, i) => expect(y).toBeGreaterThan(way[i]!));
      expect(folioAt(-1, f).y).toBeGreaterThan(f.vh * 0.9);
      expect(folioAt(-1.35, f).y).toBeGreaterThan(f.vh);
    }
  });

  it('leaves the front place without a jump', () => {
    for (const f of FRAMES) expect(Math.abs(folioAt(-1e-6, f).y - folioAt(1e-6, f).y)).toBeLessThan(0.01);
  });
});

describe('an opened picture', () => {
  // textRoom takes at least 250 pixels on both sides, which is the whole of such a window
  const tooSmall = (f: Frame): boolean => !f.stacked && f.vw < 600;
  const usable = FRAMES.filter((f) => !tooSmall(f));

  it('lies inside the window, in its own proportions, and larger than a stamp', () => {
    expect(failing(usable, (f) => everyAspect((a) => {
      const r = openedPicture(a, f);
      return liesIn(r, windowOf(f)) && Math.abs(r.h / r.w - a) < 1e-9 && r.w >= 80;
    }))).toEqual([]);
  });

  it('leaves room for the text beside it on wide windows', () => {
    const wide = usable.filter((f) => !f.stacked);
    expect(failing(wide, (f) => everyAspect((a) => openedPicture(a, f).x >= Math.min(250, f.vw * 0.3) - 1e-9 && !crowdsText(openedPicture(a, f), f)))).toEqual([]);
  });

  it('leaves room for the text below it on phones of a usual height', () => {
    const usual = STACKED.filter((f) => f.vh >= 560);
    expect(failing(usual, (f) => everyAspect((a) => !crowdsText(openedPicture(a, f), f)))).toEqual([]);
  });
  it('leaves room for the text below it on short phones', () => {
    const short = STACKED.filter((f) => f.vh < 560);
    expect(failing(short, (f) => everyAspect((a) => !crowdsText(openedPicture(a, f), f)))).toEqual([]);
  });
  it('can be seen in a small window that is about as wide as it is high', () => {
    const square = [frameOf(390, 480), ...WIDE.filter(tooSmall)];
    expect(failing(square, (f) => everyAspect((a) => openedPicture(a, f).w >= 80))).toEqual([]);
  });

  it('crowds the text once it fills the window', () => {
    for (const f of FRAMES) expect(crowdsText(windowOf(f), f)).toBe(true);
  });
});

describe('the back of the folio', () => {
  const readable = (f: Frame): boolean => {
    const back = backOfFolio(f);
    return liesIn(back, windowOf(f)) && back.w >= 240 && back.h >= 280;
  };
  const small = (f: Frame): boolean => !f.stacked && f.vw < 640;

  it('lies inside the window and is large enough to read', () => {
    expect(failing(FRAMES.filter((f) => !small(f)), readable)).toEqual([]);
  });
  it('lies inside a small window that is not a phone', () => {
    expect(failing(FRAMES.filter(small), readable)).toEqual([]);
  });

  it('leaves the first word of her name free on a phone', () => {
    for (const script of SCRIPTS) {
      expect(failing(STACKED, (f) => !overlap(writtenWords(script, f)[0]!, backOfFolio(f)))).toEqual([]);
    }
  });
  it('never cuts into her name on a wide window, unless the name leaves', () => {
    for (const script of SCRIPTS) {
      expect(failing(WIDE, (f) => aboutCoversName(f) || writtenWords(script, f).every((w) => !overlap(w, backOfFolio(f))))).toEqual([]);
    }
  });
});
