import { describe, expect, test } from 'vitest';
import * as act from '../../src/app/actions.ts';
import { pageUnder } from '../../src/app/scene.ts';
import { wishesOf } from '../../src/app/wishes.ts';
import { overWords, roomForText } from '../../src/app/words.ts';
import { placeOfClose, placeOfWords, wordsFrom, type Lengths, type Piece } from '../../src/core/layout.ts';
import type { Rect } from '../../src/core/math.ts';
import { between, looks, seeded, Visitor } from './app.fixture.ts';
import { liesIn, overlap } from './core.fixture.ts';

const WINDOWS = [[390, 844], [768, 1024], [844, 390], [900, 768], [1440, 900]] as const;
const MODES = ['deck', 'work'] as const;
const VISITS = WINDOWS.flatMap((window) => MODES.map((mode) => ({ window, mode })));

const pieceOf = (v: Visitor): Piece => v.state.pieces[v.front]!;
/** What there is to read about an opened painting. */
const readOf = (v: Visitor): Lengths | undefined => (v.state.mode === 'work' ? pieceOf(v).lengths : undefined);
const over = (v: Visitor): Rect | null => overWords(v.state, v.folios, pieceOf(v));
/** Where words may stand: at the bottom of a stacked window, otherwise at the left. */
const wordsIn = (v: Visitor): Rect => {
  const { frame } = v.state;
  if (!frame.stacked) return { x: 0, y: 0, w: roomForText(v.state, pieceOf(v)), h: frame.vh };
  const y = wordsFrom(frame, readOf(v));
  return { x: 0, y, w: frame.vw, h: frame.vh - y };
};
const slots = (v: Visitor): readonly [number, number] => {
  const { frame } = v.state;
  return [placeOfWords(frame, readOf(v)), placeOfClose(frame)].map((at) => pageUnder(v.state, v.folios, at).slot) as [number, number];
};
const steps = (values: readonly number[]): readonly number[] => values.filter((x, i) => i === 0 || x !== values[i - 1]);

/** Turns one folio and looks at every frame until the deck lies still. */
const whileTurning = (v: Visitor, folios: number, look: () => void): void => {
  v.onFrame = look;
  v.does((s) => act.step(s, folios, v.now)).settle();
};

describe('a painting on its way', () => {
  test('lies on the words exactly while it passes them, and never at rest', () => {
    for (const visit of VISITS) {
      const v = new Visitor(visit);
      expect(over(v)).toBeNull();
      let passed = 0;
      whileTurning(v, 1, () => {
        const nearest = v.folios.filter((f) => f.depth < -0.01 && f.depth > -1).at(-1);
        const sheet = nearest && (readOf(v) ? nearest.picture : nearest.paper);
        const covered = over(v);
        if (sheet && overlap(sheet, wordsIn(v))) {
          passed += 1;
          expect(covered && liesIn(sheet, covered)).toBe(true);
        }
        if (covered) expect(sheet && liesIn(sheet, covered)).toBe(true);
      });
      if (v.state.frame.stacked) expect(passed).toBeGreaterThan(3);
      expect([visit, over(v)]).toEqual([visit, null]);
    }
  });

  test('covers the old words of a phone and uncovers the new ones, without a jump', () => {
    for (const mode of MODES) {
      const v = new Visitor({ window: [390, 844], mode });
      const heights: (number | null)[] = [];
      whileTurning(v, 1, () => heights.push(over(v)?.y ?? null));
      const seen = heights.filter((y) => y !== null);
      expect(seen.length).toBeGreaterThan(5);
      // it comes from above, never turns back, and is gone below the window at the end
      seen.forEach((y, i) => i > 0 && expect(y).toBeGreaterThanOrEqual(seen[i - 1]!));
      expect(heights.indexOf(null, heights.indexOf(seen[0]!))).toBe(heights.indexOf(seen[0]!) + seen.length);
      expect(seen.at(-1)).toBeGreaterThan(0.9 * v.state.frame.vh);
    }
  });

  test('that a finger pulls down lies on them as well, until it is let go and back in its place', () => {
    const v = new Visitor({ window: [390, 844], mode: 'work' });
    const { x, y, w, h } = v.folios.find((f) => f.depth === 0)!.picture;
    v.down(x + w / 2, y + h / 2).drags({ 1: [0, 90] });
    expect(over(v)).not.toBeNull();
    v.waits(0.2).up().settle();
    expect(over(v)).toBeNull();
    expect(looks(v)).toEqual(looks(new Visitor({ window: [390, 844], mode: 'work' })));
  });
});

describe('her name', () => {
  test('stays filled with the painting of its page, however far ahead the deck races', () => {
    for (const mode of MODES) {
      for (const way of [1, -1]) {
        const v = new Visitor({ window: [1440, 900], mode });
        const flat: string[] = [];
        v.onFrame = () => {
          const { from, to } = v.scene;
          for (const page of [from, ...(to ? [to] : [])]) if (page.filled < 1) flat.push(`${v.state.deck.pos.x.toFixed(1)}: work ${page.work}`);
          const kept = wishesOf(v.state).filter((wish) => wish.part === 'letters').map((wish) => wish.work);
          expect(kept).toEqual(expect.arrayContaining([from.work, ...(to ? [to.work] : [])]));
        };
        for (let i = 0; i < 4; i++) v.does((s) => act.step(s, way, v.now)).frames(2);
        v.settle();
        expect(flat).toEqual([]);
      }
    }
  });
});

describe('the words', () => {
  test('and the button at the top change once, when the strokes of the new page have gone over them', () => {
    for (const visit of VISITS) {
      for (const way of [1, -1]) {
        const v = new Visitor(visit);
        const seen: (readonly [number, number])[] = [slots(v)];
        whileTurning(v, way, () => {
          const { from, to, f: share } = v.state.ground;
          const f = from === way ? 1 : to === way ? share : 0;
          if (f < 0.12) expect(slots(v)).toEqual([0, 0]);
          if (f > 0.7) expect(slots(v)).toEqual([way, way]);
          seen.push(slots(v));
        });
        expect([visit, steps(seen.map(([words]) => words)), steps(seen.map(([, close]) => close))]).toEqual([visit, [0, way], [0, way]]);
      }
    }
  });

  test('belong to the painting in front whenever the deck lies still', () => {
    const random = seeded(12);
    for (const visit of VISITS) {
      const v = new Visitor(visit);
      for (let i = 0; i < 8; i++) {
        v.does((s) => act.step(s, Math.round(between(random, -2, 2)), v.now)).waits(between(random, 0, 0.6));
      }
      v.settle();
      expect(slots(v)).toEqual([act.frontSlot(v.state), act.frontSlot(v.state)]);
    }
  });

  test('take a colour of the painting as soon as its strokes lie under them, not before', () => {
    const v = new Visitor({ window: [390, 844], mode: 'work' });
    const words = (): string => pageUnder(v.state, v.folios, placeOfWords(v.state.frame, readOf(v))).colours.page;
    const own = words();
    const hex = v.state.works[v.front]!.pigments[0]!.hex;
    v.does((s) => act.paintPage(s, hex));
    const seen = [words()];
    v.onFrame = () => seen.push(words());
    v.settle();
    expect(seen.filter((c, i) => i === 0 || c !== seen[i - 1])).toEqual([own, hex]);
    expect(seen.indexOf(hex)).toBeGreaterThan(3);
  });
});
