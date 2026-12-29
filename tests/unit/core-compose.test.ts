import { describe, expect, it } from 'vitest';
import { composeFolios, detailFor, folioUnder, lowered, scriptOf, type FolioDraw } from '../../src/core/compose.ts';
import { deckAt, depthOf, goTo, tickDeck, turn, type Deck } from '../../src/core/deck.ts';
import { frameOf, mountedAt, openedPicture, RULED, UNITS, widthOf } from '../../src/core/layout.ts';
import { refilter, sequenceOf } from '../../src/core/sequence.ts';
import {
  allFinite, anyStep, ASPECTS, between, failing, FRAMES, LAPTOP, liesIn, nameOf, pieceOf, poseWith, scrollBy, seeded, upTo,
  wholeBetween, windowOf,
} from './core.fixture.ts';

const MOVED = [LAPTOP, frameOf(280, 480), frameOf(390, 844), frameOf(1024, 768), frameOf(5120, 2160)];

const frontOf = (folios: readonly FolioDraw[]): FolioDraw => folios.find((f) => f.depth === 0)!;

/** Pushes the deck about and gives every picture of the way to `see`. */
const wander = (seed: number, see: (deck: Deck, dt: number) => void, frames = 150): void => {
  const random = seeded(seed);
  let d = deckAt(wholeBetween(random, -9, 9));
  let now = 5000;
  for (let i = 0; i < frames; i++) {
    const dt = anyStep(random);
    now += dt * 1000;
    const luck = random();
    if (luck < 0.1) d = turn(d, random() < 0.5 ? 1 : -1, now);
    else if (luck < 0.3) d = scrollBy(d, between(random, -240, 240), now);
    else if (luck < 0.33) d = goTo(d, Math.round(d.pos.x) + wholeBetween(random, -3, 5));
    d = tickDeck(d, now, dt);
    see(d, dt);
  }
};

describe('the deck at rest', () => {
  it('shows the front picture whole inside every window', () => {
    expect(failing(FRAMES, (frame) => ASPECTS.every((aspect) => {
      const front = frontOf(composeFolios(poseWith({ frame, pieces: Array.from({ length: 14 }, () => pieceOf(aspect)) })));
      return liesIn(front.picture, front.paper) && liesIn(front.paper, windowOf(frame)) && front.alpha === 1;
    }))).toEqual([]);
  });

  it('shows different works when there are at least three, also after a change of filter', () => {
    const random = seeded(50);
    for (let n = 3; n <= 40; n++) {
      const first = sequenceOf(upTo(n));
      const part = upTo(n).filter((w) => w < 3 || random() < 0.4).map((w) => n - 1 - w).reverse();
      const front = wholeBetween(random, -20, 20);
      const changed = refilter(first, part, front);
      for (const [sequence, slot] of [[first, front], [changed.seq, changed.front]] as const) {
        const seen = composeFolios(poseWith({ sequence, deck: deckAt(slot) })).filter((f) => f.alpha > 0);
        expect(new Set(seen.map((f) => f.work)).size).toBe(seen.length);
      }
    }
  });

  it('works with a single painting', () => {
    const folios = composeFolios(poseWith({ sequence: sequenceOf([0]) }));
    expect(allFinite(folios)).toBe(true);
    expect(frontOf(folios).work).toBe(0);
  });
});

describe('the deck in motion', () => {
  it('paints from back to front, and no folio hides one that lies before it', () => {
    MOVED.forEach((frame, seed) => {
      for (let n = 1; n <= 40; n += 3) {
        wander(seed * 50 + n, (deck) => {
          const folios = composeFolios(poseWith({ frame, deck, sequence: sequenceOf(upTo(n)) }));
          expect(allFinite(folios)).toBe(true);
          folios.slice(1).forEach((folio, i) => {
            expect(folio.depth).toBeLessThan(folios[i]!.depth);
            expect(folio.paper.y).toBeGreaterThanOrEqual(folios[i]!.paper.y);
          });
        }, 60);
      }
    });
  });

  it('never leaves out a folio that should be seen', () => {
    for (let seed = 0; seed < 25; seed++) {
      wander(seed, (deck) => {
        const slots = new Set(composeFolios(poseWith({ deck })).map((f) => f.slot));
        for (let slot = Math.floor(deck.pos.x) - 3; slot < deck.pos.x + 7; slot++) {
          const depth = depthOf(deck, slot);
          if (depth > -1.3 && depth < 5.6) expect(slots.has(slot)).toBe(true);
        }
      });
    }
  });

  it('draws at least the part of a rear folio that shows above the one in front of it', () => {
    for (let seed = 0; seed < 25; seed++) {
      wander(seed, (deck) => {
        const folios = composeFolios(poseWith({ deck }));
        folios.slice(0, -1).forEach((folio, i) => {
          const shows = Math.min(1, (folios[i + 1]!.paper.y - folio.paper.y) / folio.paper.h);
          expect(folio.visible).toBeGreaterThanOrEqual(shows);
        });
      });
    }
  });

  /** How strongly the same work can be seen twice while the deck turns. */
  const twice = (n: number, turns: number): number => {
    let deck = deckAt(0);
    for (let i = 0; i < Math.abs(turns); i++) deck = turn(deck, Math.sign(turns), 5000);
    let most = 0;
    for (let i = 0; i < 150; i++) {
      deck = tickDeck(deck, 5000 + i * 16, 0.016);
      const seen = composeFolios(poseWith({ deck, sequence: sequenceOf(upTo(n)) })).filter((f) => f.paper.y < LAPTOP.vh);
      for (const a of seen) {
        for (const b of seen) if (a.slot < b.slot && a.work === b.work) most = Math.max(most, Math.min(a.alpha, b.alpha));
      }
    }
    return most;
  };

  it('shows no work twice while one folio is turned, either way', () => {
    for (let n = 3; n <= 20; n++) expect([n, twice(n, 1), twice(n, -1)]).toEqual([n, 0, 0]);
  });

  // six abstracts, two quick clicks back: the last strip and the arriving folio are the same work
  it('shows no work twice while a small deck is turned back quickly', () => {
    for (let n = 3; n <= 7; n++) expect([n, twice(n, -2)]).toEqual([n, 0]);
  });
});

describe('opening and turning over', () => {
  it('ends at the opened picture alone, on every window', () => {
    for (const frame of FRAMES.filter((f) => f.stacked || f.vw >= 600)) {
      const folios = composeFolios(poseWith({ frame, open: 1 }));
      const front = frontOf(folios);
      const goal = openedPicture(poseWith().pieces[front.work]!, frame);
      expect(front.picture.x, nameOf(frame)).toBeCloseTo(goal.x, 6);
      expect(front.picture.w).toBeCloseTo(goal.w, 6);
      expect(front.paperAlpha).toBe(0);
      expect(folios.filter((f) => f.alpha > 0 && f.depth >= 0)).toHaveLength(1);
    }
  });

  it('paints the next picture on the page while the one in front leaves, and takes it back the same way', () => {
    const at = (x: number, open = 1): FolioDraw => {
      const deck: Deck = { ...deckAt(0), pos: { x, v: 0 }, tails: deckAt(x).tails };
      return composeFolios(poseWith({ deck, open })).find((f) => f.slot === 1)!;
    };
    const shares = Array.from({ length: 41 }, (_, i) => at(i / 40).come);
    expect([shares[0], at(0).alpha, shares[40], at(1).alpha]).toEqual([0, 0, 1, 1]);
    shares.forEach((share, i) => i > 0 && expect(share).toBeGreaterThanOrEqual(shares[i - 1]!));
    // no step is large enough to look like a cut
    expect(Math.max(...shares.map((share, i) => share - (shares[i - 1] ?? 0)))).toBeLessThan(0.06);
    // on the deck it is always there
    for (const x of [0, 0.2, 0.7, 1]) expect(at(x, 0).come).toBe(1);
  });

  it('lets a turned picture leave the window completely, however large it is', () => {
    for (const frame of MOVED) {
      for (const zoom of [1, 6, 24]) {
        const folios = composeFolios(poseWith({ frame, open: 1, view: { zoom, x: 0, y: 0 } }));
        const left = folios.find((f) => f.depth === -1)!;
        expect(left.picture.y).toBeGreaterThanOrEqual(frame.vh);
      }
    }
  });

  it('ends on the back of the folio, where the text stands', () => {
    for (const frame of MOVED) {
      const pose = poseWith({ frame, turned: 1 });
      const { picture, paper, turned } = frontOf(composeFolios(pose));
      const { x, y, w, h } = pose.back;
      const there = { x: expect.closeTo(x, 6), y: expect.closeTo(y, 6), w: expect.closeTo(w, 6), h: expect.closeTo(h, 6) };
      // no strip of its paper is left where the painting was
      expect([picture, paper, turned]).toEqual([there, there, 1]);
    }
  });

  it('gives finite numbers and alphas from 0 to 1 at every moment', () => {
    const random = seeded(51);
    for (let run = 0; run < 1500; run++) {
      const folios = composeFolios(poseWith({
        frame: MOVED[run % MOVED.length]!,
        deck: scrollBy(deckAt(wholeBetween(random, -9, 9)), between(random, -240, 240), 0),
        open: random(), turned: random(), squared: random(), intro: random(), life: random(),
        lifeRectOf: () => (random() < 0.5 ? null : { x: 10, y: 10, w: 900, h: 700 }),
        lifts: new Map([[1, random()], [2, random()]]),
      }));
      expect(allFinite(folios)).toBe(true);
      expect(folios.every((f) => [f.alpha, f.come, f.paperAlpha, f.visible].every((v) => v >= 0 && v <= 1))).toBe(true);
    }
  });
});

describe('folios that come up from the pile', () => {
  it('stay inside the window, also the furthest one', () => {
    const lifts = new Map(upTo(7).map((slot) => [slot, 1]));
    expect(failing(FRAMES, (frame) => composeFolios(poseWith({ frame, lifts })).every((f) => f.alpha === 0 || f.paper.y > 0))).toEqual([]);
  });

  it('are found where they lie when nobody points at them', () => {
    for (const frame of MOVED) {
      const lifting = { frame, lifts: new Map([[1, 1], [2, 0.4], [5, 1]]) };
      const [down, flat] = [lowered(composeFolios(poseWith(lifting)), lifting), composeFolios(poseWith({ frame }))];
      down.forEach((folio, i) => expect(folio.paper.y).toBeCloseTo(flat[i]!.paper.y, 9));
    }
  });
});

describe('what the folio in front hides', () => {
  it('ends where that folio begins, also where its margin has become the page', () => {
    const folios = composeFolios(poseWith());
    folios.slice(0, -1).forEach((folio, i) => {
      if (folio.depth > 0.02) expect(folio.bottom).toBe(folios[i + 1]!.paper.y);
    });
    expect(frontOf(folios).bottom).toBeNull();
  });

  it('is not hidden by a folio one can see through', () => {
    const folios = composeFolios(poseWith({ open: 0.8 }));
    expect(folios.filter((f) => f.depth > 0.02 && f.depth < 1.5).every((f) => f.bottom === null)).toBe(true);
  });
});

describe('the margin of the folio in front', () => {
  const marginAt = (change: Parameters<typeof poseWith>[0]): number => {
    const { paper, picture } = frontOf(composeFolios(poseWith(change)));
    return paper.w - picture.w;
  };

  it('is the page itself once the page has its colour, so only the ruled lines are left of it', () => {
    expect(marginAt({})).toBeCloseTo((2 * RULED * LAPTOP.folio.w) / UNITS, 6);
  });

  it('is paper as long as the page still has another colour, or the deck is just arriving', () => {
    const paper = LAPTOP.folio.w * widthOf(LAPTOP, ASPECTS[0]);
    expect(frontOf(composeFolios(poseWith({ ground: { from: 1, to: 1, f: 0 } }))).paper.w).toBeCloseTo(paper, 6);
    expect(frontOf(composeFolios(poseWith({ intro: 0.5 }))).paper.w).toBeCloseTo(paper, 6);
  });
});

describe('a painting that lies', () => {
  const aspect = 6.5 / 8.5;
  const pieces = Array.from({ length: 14 }, () => ({ ...poseWith().pieces[0]!, aspect }));
  const at = (x: number): Deck => ({ ...deckAt(0), pos: { x, v: 0 }, tails: deckAt(x).tails });

  it('is as large in front as one that stands, and hangs in the middle of its place', () => {
    const [lying, standing] = [mountedAt(LAPTOP, aspect), mountedAt(LAPTOP, 1 / aspect)];
    expect(lying.w).toBeCloseTo(standing.h, 6);
    expect(lying.h).toBeCloseTo(standing.w, 6);
    expect(lying.y + lying.h / 2).toBeCloseTo(standing.y + standing.h / 2, 6);
    expect(frontOf(composeFolios(poseWith({ pieces }))).picture).toEqual(expect.objectContaining({ w: expect.closeTo(lying.w, 6), y: expect.closeTo(lying.y, 6) }));
  });

  it('takes the width of a tablet too, and on a phone as much as there is', () => {
    const [tablet, phone] = [frameOf(820, 1180), frameOf(390, 844)];
    expect(mountedAt(tablet, aspect).w).toBeCloseTo(0.9 * 820, 6);
    expect(mountedAt(tablet, aspect).w).toBeGreaterThan(1.15 * mountedAt(tablet, 1 / aspect).w);
    expect(mountedAt(phone, aspect).w).toBeCloseTo(0.9 * 390, 6);
  });

  it('keeps its sides when it arrives behind a narrower sheet, and hides behind the page once that one lies in front', () => {
    const standing = { ...poseWith().pieces[0]!, aspect: 8.5 / 6.5 };
    const mixed = pieces.map((piece, i) => (i === 1 ? piece : standing));
    for (const frame of [LAPTOP, frameOf(1200, 900)]) {
      const onTheWay = composeFolios(poseWith({ frame, pieces: mixed, deck: at(0.68) })).find((f) => f.slot === 1)!;
      expect(onTheWay.bottom).not.toBeNull();
      expect(onTheWay.sides[0]).toBeGreaterThan(onTheWay.paper.x);
      expect(onTheWay.sides[1]).toBeLessThan(onTheWay.paper.x + onTheWay.paper.w);
      expect(onTheWay.visible).toBe(1);
    }
    for (const frame of FRAMES) {
      for (const aspect of ASPECTS) {
        const behind = composeFolios(poseWith({ frame, pieces: pieces.map((piece) => ({ ...piece, aspect })) })).find((f) => f.slot === 1)!;
        expect(behind.bottom).not.toBeNull();
        expect(behind.sides[0]).toBeLessThanOrEqual(behind.paper.x);
        expect(behind.sides[1]).toBeGreaterThanOrEqual(behind.paper.x + behind.paper.w);
      }
    }
  });

  it('is found where it shows beside the sheet that leaves', () => {
    const standing = { ...poseWith().pieces[0]!, aspect: 8.5 / 6.5 };
    const folios = composeFolios(poseWith({ frame: frameOf(1200, 900), pieces: pieces.map((piece, i) => (i === 1 ? piece : standing)), deck: at(0.68) }));
    const { paper, bottom } = folios.find((f) => f.slot === 1)!;
    expect(folioUnder(folios, paper.x + 2, bottom! + 20)).toMatchObject({ folio: { slot: 1 } });
  });

  it('waits in the pile at the width of the others, and grows as it comes forward', () => {
    const widths = [0, 0.25, 0.5, 0.75, 1].map((x) => composeFolios(poseWith({ pieces, deck: at(x) })).find((f) => f.slot === 1)!.picture.w);
    widths.slice(1).forEach((w, i) => expect(w).toBeGreaterThan(widths[i]!));
    expect(widths[0]).toBeLessThan(LAPTOP.folio.w);
  });
});

describe('pointing at the deck', () => {
  it('finds the front picture, its margin, the strips behind, and nothing beside them', () => {
    const folios = composeFolios(poseWith());
    const { paper, picture } = frontOf(folios);
    const middle = paper.x + paper.w / 2;
    expect(paper.w).toBeGreaterThan(picture.w + 4);
    expect(folioUnder(folios, middle, picture.y + picture.h / 2)).toMatchObject({ folio: { depth: 0 }, onPicture: true });
    expect(folioUnder(folios, paper.x + 2, paper.y + 2)).toMatchObject({ folio: { depth: 0 }, onPicture: false });
    expect(folioUnder(folios, middle, paper.y - 5)).toMatchObject({ folio: { depth: 1 } });
    expect(folioUnder(folios, 3, 3)).toBeNull();
  });

  it('does not find a picture of which less than half has been painted', () => {
    const deck: Deck = { ...deckAt(0), pos: { x: 0.3, v: 0 }, tails: deckAt(0.3).tails };
    const folios = composeFolios(poseWith({ deck, open: 1 }));
    const { picture, come } = folios.find((f) => f.slot === 1)!;
    expect(come > 0 && come < 0.5).toBe(true);
    expect(folioUnder(folios, picture.x + picture.w / 2, picture.y + 3)).toBeNull();
  });
});

describe('how finely a folio is painted', () => {
  it('is exact in front at rest, broad while it waits for its picture, and never outside the scale', () => {
    expect(detailFor(0, 0, true, 0)).toBe(5);
    expect(detailFor(0, 0, false, 0)).toBeLessThan(2);
    for (let depth = -1.35; depth <= 6; depth += 0.05) {
      for (const speed of [-30, -2, 0, 0.5, 9]) {
        const level = detailFor(depth, speed, true, 0);
        expect(level >= 1.1 && level <= 5).toBe(true);
        expect(level).toBeLessThanOrEqual(detailFor(depth, 0, true, 0));
      }
    }
  });
});

describe('the script of her name', () => {
  it('alternates from folio to folio, also below zero', () => {
    for (let slot = -9; slot < 9; slot++) expect(scriptOf(slot)).not.toBe(scriptOf(slot + 1));
    expect(scriptOf(0)).toBe('latin');
  });
});
