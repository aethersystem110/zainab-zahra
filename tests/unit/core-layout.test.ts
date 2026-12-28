import { describe, expect, it } from 'vitest';
import {
  aboutAt, captionRoom, crowdsText, DEPTH, fadeAt, FOLIO, folioAt, frameOf, hasRoom, headroomOf, leavesWindow, LONGEST, MOST, mountedAt, NO_INSETS,
  openedPainting, openedPicture, paintingAt, pictureOn, roomsOf, stackOf, wayOut, wordsFrom, type AboutPlace, type Frame,
} from '../../src/core/layout.ts';
import {
  allFinite, ASPECTS, failing, FRAMES, freeIn, LAPTOP, liesIn, LONG, NOTCHED, overlap, pieceOf, SHORT, STACKED, TEXTS, TOLD,
  WIDE, windowOf,
} from './core.fixture.ts';

/** On a narrow window the text stands in the last pixels at the bottom. */
const FOOT = 128;

const everyAspect = (holds: (aspect: number) => boolean): boolean => ASPECTS.every(holds);

/** True where an opened painting, however much there is to read about it, leaves the words their place. */
const clearOfWords = (f: Frame): boolean =>
  TOLD.every((lengths) => everyAspect((a) => !crowdsText(openedPicture(pieceOf(a, lengths), f), lengths, f)));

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

describe('the painting in front', () => {
  it('is what one comes for: it takes three quarters of the height of a desk, or nearly the width of a phone', () => {
    for (const [vw, vh] of [[1280, 720], [1440, 900], [1512, 860], [1920, 1080], [2560, 1300]] as const) {
      const { h } = mountedAt(frameOf(vw, vh), 8.5 / 6.5);
      expect(h / vh, `${vw} x ${vh}`).toBeGreaterThan(0.75);
    }
    for (const [vw, vh] of [[390, 844], [375, 812], [412, 915], [430, 932]] as const) {
      expect(mountedAt(frameOf(vw, vh), 8.5 / 6.5).w / vw, `${vw} x ${vh}`).toBeGreaterThan(0.86);
    }
  });

  it('is whole in every window, whichever way it lies, and leaves her name a place beside it', () => {
    expect(failing(FRAMES, (f) => everyAspect((a) => liesIn(paintingAt(f, a), windowOf(f))))).toEqual([]);
    expect(failing(WIDE, (f) => everyAspect((a) => paintingAt(f, a).w <= 0.7 * f.vw))).toEqual([]);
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

  it('have room to come up, but not out of the window or into the word above them', () => {
    for (const f of FRAMES) {
      const roof = f.stacked ? stackOf(f).word.y + stackOf(f).word.h : 0;
      for (const depth of depths) expect(folioAt(depth, f).y - headroomOf(depth, f)).toBeGreaterThanOrEqual(Math.min(roof, folioAt(depth, f).y));
      expect(headroomOf(1, f)).toBeGreaterThan(8);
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

  it('is out of sight afterwards exactly where that is said of it', () => {
    for (const f of [...FRAMES, ...NOTCHED]) expect(folioAt(-1, f).y > f.vh).toBe(leavesWindow(f));
    expect([leavesWindow(frameOf(390, 844)), leavesWindow(LAPTOP)]).toEqual([true, false]);
  });

  it('is out of sight as well when it goes to the side', () => {
    for (const f of FRAMES) expect(f.folio.x + f.folio.w - wayOut(f.folio)).toBeLessThan(0);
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
      const r = openedPicture(pieceOf(a), f);
      return liesIn(r, windowOf(f)) && Math.abs(r.h / r.w - a) < 1e-9 && r.w >= 80;
    }))).toEqual([]);
  });

  it('leaves room for the text beside it on wide windows', () => {
    const wide = usable.filter((f) => !f.stacked);
    expect(failing(wide, (f) => clearOfWords(f) && everyAspect((a) => openedPicture(pieceOf(a), f).x >= Math.min(250, f.vw * 0.3) - 1e-9))).toEqual([]);
  });

  it('leaves room for the text below it on phones of a usual height', () => {
    const usual = STACKED.filter((f) => f.vh >= 560);
    expect(failing(usual, clearOfWords)).toEqual([]);
  });
  it('leaves room for the text below it on short phones', () => {
    const short = STACKED.filter((f) => f.vh < 560);
    expect(failing(short, clearOfWords)).toEqual([]);
  });

  it('is the larger on a phone, the less there is to read below it', () => {
    for (const [vw, vh] of [[390, 844], [360, 640], [430, 932]] as const) {
      // a tall one, which the sides of the window do not hold back
      const [little, today, much] = TOLD.map((lengths) => openedPicture(pieceOf(2.3, lengths), frameOf(vw, vh)).h) as [number, number, number];
      expect(little).toBeGreaterThan(today * 1.2);
      expect(today).toBeGreaterThan(much);
      expect(much).toBeGreaterThan(vh * 0.25);
    }
  });

  it('is as large as ever beside the words of a wide window', () => {
    for (const f of WIDE) expect(openedPicture(pieceOf(1.25, LONG), f)).toEqual(openedPicture(pieceOf(1.25, SHORT), f));
  });

  it('keeps its place when a text has no end', () => {
    const endless = { ...LONG, title: 100 * MOST.title, note: 100 * MOST.note };
    for (const f of STACKED) expect(openedPicture(pieceOf(1.25, endless), f)).toEqual(openedPicture(pieceOf(1.25, LONG), f));
  });

  it('can be seen in a small window that is about as wide as it is high', () => {
    const square = [frameOf(390, 480), ...WIDE.filter(tooSmall)];
    expect(failing(square, (f) => everyAspect((a) => openedPicture(pieceOf(a), f).w >= 80))).toEqual([]);
  });

  it('shows all its ruled lines', () => {
    expect(failing(usable, (f) => everyAspect((a) => liesIn(openedPainting(pieceOf(a), f), windowOf(f))))).toEqual([]);
  });

  it('has grown together with its ruled lines', () => {
    for (const f of usable) {
      for (const aspect of ASPECTS) {
        const [small, picture, large] = [paintingAt(f, aspect), openedPicture(pieceOf(aspect), f), openedPainting(pieceOf(aspect), f)];
        const mounted = mountedAt(f, aspect);
        expect(liesIn(picture, large)).toBe(true);
        expect((large.w - picture.w) / picture.w).toBeCloseTo(small.w / mounted.w - 1, 9);
      }
    }
  });

  it('crowds the text once it fills the window', () => {
    for (const f of FRAMES) expect(crowdsText(windowOf(f), LONGEST, f)).toBe(true);
  });
});

describe('the text about her', () => {
  const always = (holds: (place: AboutPlace, text: number, f: Frame) => boolean, frames = FRAMES): readonly string[] =>
    failing(frames, (f) => TEXTS.every((text) => holds(aboutAt(f, text), text, f)));

  it('lies whole inside the window, in lines that are long enough to read', () => {
    expect(always(({ back }, _, f) => liesIn(back, windowOf(f)) && back.w >= 240 && back.w <= 620)).toEqual([]);
  });

  it('has a page exactly as high as itself, or as high as the window allows', () => {
    expect(always(({ back }, text, f) => back.h === text || (back.h < text && back.h >= Math.min(280, f.vh * 0.6)))).toEqual([]);
  });

  it('leaves the menu at the lower edge free', () => {
    expect(always(({ back }, _, f) => {
      const menu = f.stacked ? { x: 0, y: f.vh - 48, w: f.vw, h: 48 } : { x: f.vw - 292, y: f.vh - 46, w: 292, h: 46 };
      return !overlap(back, menu);
    })).toEqual([]);
  });

  it('leaves her large name in its place in the windows most people have', () => {
    // with the height the text has there today
    const usual = [
      [1280, 720, 600], [1366, 768, 600], [1440, 900, 600], [1920, 1080, 660],
      [390, 844, 520], [412, 915, 500], [768, 1024, 460], [1024, 1366, 500],
    ] as const;
    for (const [vw, vh, text] of usual) expect(aboutAt(frameOf(vw, vh), text).crowded, `${vw} x ${vh}`).toBe(false);
  });

  it('keeps its page inside what her name stands around', () => {
    expect(always(({ back, front }) => liesIn(back, front))).toEqual([]);
  });
});

describe('a window that the camera or a bar covers in part', () => {
  it('keeps the painting in front in its free part', () => {
    expect(failing(NOTCHED, (f) => everyAspect((a) => liesIn(paintingAt(f, a), freeIn(f))))).toEqual([]);
  });

  it('keeps the words at the bottom above the bar, and the painting above the words', () => {
    const upright = NOTCHED.filter((f) => f.stacked);
    expect(failing(upright, (f) => everyAspect((a) => {
      const words = f.vh - f.safe.bottom - FOOT;
      return wordsFrom(f) <= words && stackOf(f).lower.y + stackOf(f).lower.h <= words + 0.001 && paintingAt(f, a).y > f.safe.top;
    }))).toEqual([]);
  });

  it('keeps an opened painting with its ruled lines free, and clear of the words', () => {
    expect(failing(NOTCHED, (f) => everyAspect((a) =>
      liesIn(openedPainting(pieceOf(a), f), freeIn(f)) && !crowdsText(openedPicture(pieceOf(a), f), LONGEST, f)))).toEqual([]);
  });

  it('leaves the words beside an opened painting as much room as without a camera, or nearly', () => {
    for (const f of NOTCHED.filter((g) => !g.stacked)) {
      const bare = openedPicture(pieceOf(1.25), frameOf(f.vw, f.vh));
      expect(openedPicture(pieceOf(1.25), f).x - f.safe.left).toBeGreaterThan(bare.x * 0.8 - 1);
    }
  });

  it('keeps the text about her in its free part, and the menu free', () => {
    expect(failing(NOTCHED, (f) => TEXTS.every((text) => {
      const { back, front } = aboutAt(f, text);
      const menu = f.stacked
        ? { x: 0, y: f.vh - f.safe.bottom - 48, w: f.vw, h: 48 }
        : { x: f.vw - f.safe.right - 292, y: f.vh - f.safe.bottom - 46, w: 292, h: 46 };
      return liesIn(back, freeIn(f)) && liesIn(back, front) && !overlap(back, menu);
    }))).toEqual([]);
  });

  it('changes nothing where nothing is covered', () => {
    expect(frameOf(1440, 900, { top: 0, right: 0, bottom: 0, left: 0 })).toEqual(LAPTOP);
  });
});

describe('text that someone reads larger than usual', () => {
  const larger = (vw: number, vh: number, text: number): Frame => frameOf(vw, vh, NO_INSETS, text);
  /** The steps of the text size on an iPhone, and of the browsers on a computer. */
  const STEPS = [1.15, 1.25, 1.5, 1.75, 2] as const;
  const roomy = STEPS.flatMap((text) => FRAMES.map(({ vw, vh }) => larger(vw, vh, text))).filter(hasRoom);

  it('changes nothing at its usual size', () => {
    expect(larger(390, 844, 1)).toEqual(frameOf(390, 844));
  });

  it('gets a place that grows with it', () => {
    for (const [vw, vh] of [[390, 844], [820, 1180], [1180, 820], [844, 390]] as const) {
      const [usual, large] = [frameOf(vw, vh), larger(vw, vh, 1.3)];
      if (usual.stacked) {
        for (const opened of [undefined, ...TOLD]) expect(wordsFrom(large, opened)).toBeLessThan(wordsFrom(usual, opened));
      } else {
        expect(captionRoom(large)).toBeGreaterThan(captionRoom(usual));
        expect(roomsOf(large).left).toBeGreaterThan(roomsOf(usual).left);
      }
    }
  });

  it('leaves the paintings clear of it, and large enough to look at', () => {
    expect(failing(roomy, (f) => everyAspect((a) => {
      const picture = openedPicture(pieceOf(a), f);
      return liesIn(openedPainting(pieceOf(a), f), windowOf(f)) && !crowdsText(picture, LONGEST, f) && Math.max(picture.w / f.vw, picture.h / f.vh) >= 0.2;
    }))).toEqual([]);
    expect(failing(roomy.filter((f) => f.stacked), (f) => stackOf(f).lower.y + stackOf(f).lower.h <= wordsFrom(f) + 0.001)).toEqual([]);
  });

  it('has room beside the paintings on a phone up to half as large again, and on a computer up to twice as large', () => {
    expect([1.15, 1.3, 1.5].map((text) => hasRoom(larger(390, 844, text)))).toEqual([true, true, true]);
    expect([1.5, 1.7].map((text) => hasRoom(larger(1512, 900, text)))).toEqual([true, true]);
  });

  it('has none where it would leave next to nothing to a painting, or would not fit itself', () => {
    expect([larger(390, 844, 2), larger(844, 390, 1.6), larger(1180, 820, 2), larger(1512, 900, 2.5)].map(hasRoom)).toEqual([false, false, false, false]);
  });

  it('has room at its usual size in every window but the smallest', () => {
    const phones = [[270, 480], [277, 500], [300, 480], [320, 568], [360, 640], [568, 320], [667, 331], [844, 340]] as const;
    expect(phones.filter(([vw, vh]) => !hasRoom(frameOf(vw, vh)))).toEqual([]);
    expect(failing([...FRAMES, ...NOTCHED], hasRoom)).toEqual([]);
    expect([frameOf(320, 200), frameOf(250, 500), frameOf(480, 230)].map(hasRoom)).toEqual([false, false, false]);
  });
});
