import { deckAt, type Deck } from '../core/deck.ts';
import { groundAt, type Ground } from '../core/ground.ts';
import type { Frame } from '../core/layout.ts';
import type { Spring } from '../core/math.ts';
import { sequenceOf, type Sequence } from '../core/sequence.ts';
import type { Colours, Kind, Work } from '../core/types.ts';
import { FIT, type View } from '../core/zoom.ts';
import { EMPTY_TRAIL, type Trail } from '../render/trail.ts';

export type Filter = 'all' | Kind;
export type Mode = 'deck' | 'work' | 'about';

/** The page takes another colour, brushed over the old one. */
export interface Wash {
  readonly from: Colours;
  readonly to: Colours;
  readonly f: number;
}

/** The opening: dabs land, then the page is brushed over them and the deck arrives. */
export interface Intro {
  readonly grow: number;
  readonly brush: number;
  readonly waited: number;
}

export interface AppState {
  readonly works: readonly Work[];
  readonly frame: Frame;
  /** True when the visitor asked their device for less motion. */
  readonly calm: boolean;
  readonly mode: Mode;
  readonly filter: Filter;
  /** A filter that waits until the deck has squared up. */
  readonly nextFilter: Filter | null;
  readonly deck: Deck;
  readonly sequence: Sequence;
  readonly ground: Ground;
  readonly intro: Intro;
  /** 0 = the painting on its folio, 1 = the painting alone. */
  readonly open: Spring;
  /** How far a visitor has pushed an opened painting away; at 1 it goes back to its folio. */
  readonly away: number;
  /** 0 = the painting, 1 = the back of the folio. */
  readonly turned: Spring;
  /** 0 = fanned out, 1 = one pile. */
  readonly squared: Spring;
  /** 0 = opened size, 1 = real size. */
  readonly life: Spring;
  readonly lifeSize: boolean;
  /** How far a visitor has moved a painting that is larger than the screen at its real size. */
  readonly lifeShift: { readonly x: number; readonly y: number };
  readonly pixelsPerMm: number;
  readonly view: View;
  readonly viewTarget: View;
  readonly lift: { readonly slot: number; readonly amount: number } | null;
  readonly liftSlot: number | null;
  readonly tilt: readonly [number, number];
  readonly tiltTarget: readonly [number, number];
  readonly lens: { readonly u: number; readonly v: number; readonly amount: number };
  readonly lensOn: boolean;
  /** How finely each visible folio is painted, by slot. */
  readonly detail: ReadonlyMap<number, number>;
  /** How much of the full scan is mixed into the front painting. */
  readonly scan: number;
  readonly only: { readonly hex: string | null; readonly amount: number };
  readonly onlyHex: string | null;
  readonly wash: Wash | null;
  /** The page colour a visitor picked from the painting, for the front folio only. */
  readonly tint: { readonly slot: number; readonly colours: Colours } | null;
  readonly trail: Trail;
}

export const REST: Spring = { x: 0, v: 0 };
export const FULL: Spring = { x: 1, v: 0 };
export const INTRO_DONE: Intro = { grow: 1, brush: 1, waited: 0 };
export const INTRO_START: Intro = { grow: 0, brush: 0, waited: 0 };

export interface Start {
  readonly works: readonly Work[];
  readonly frame: Frame;
  readonly calm: boolean;
  readonly mode: Mode;
  /** The work in front. */
  readonly work: number;
  readonly pixelsPerMm: number;
}

export const startState = ({ works, frame, calm, mode, work, pixelsPerMm }: Start): AppState => ({
  works,
  frame,
  calm,
  mode,
  filter: 'all',
  nextFilter: null,
  deck: deckAt(work),
  sequence: sequenceOf(works.map((_, i) => i)),
  ground: groundAt(work),
  intro: calm || mode !== 'deck' ? INTRO_DONE : INTRO_START,
  open: mode === 'work' ? FULL : REST,
  away: 0,
  turned: mode === 'about' ? FULL : REST,
  squared: REST,
  life: REST,
  lifeSize: false,
  lifeShift: { x: 0, y: 0 },
  pixelsPerMm,
  view: FIT,
  viewTarget: FIT,
  lift: null,
  liftSlot: null,
  tilt: [0, 0],
  tiltTarget: [0, 0],
  lens: { u: 0.5, v: 0.5, amount: 0 },
  lensOn: false,
  detail: new Map(),
  scan: 0,
  only: { hex: null, amount: 0 },
  onlyHex: null,
  wash: null,
  tint: null,
  trail: EMPTY_TRAIL,
});

export const setOf = (works: readonly Work[], filter: Filter): readonly number[] =>
  works.flatMap((work, i) => (filter === 'all' || work.kind === filter ? [i] : []));
