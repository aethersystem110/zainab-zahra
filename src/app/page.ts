import { restOf } from '../core/deck.ts';
import { SHORTEST, tickGround } from '../core/ground.ts';
import { approach } from '../core/math.ts';
import { workAt } from '../core/sequence.ts';
import type { Colours } from '../core/types.ts';
import type { AppState, Wash } from './state.ts';

const ownColours = ({ works, sequence }: AppState, slot: number): Colours => works[workAt(sequence, slot)]!.colours;

/** The colours the page of a folio wears. Its text changes in the middle of the painting. */
export const coloursAt = (state: AppState, slot: number): Colours => {
  const { wash } = state;
  if (wash?.slot !== slot) return ownColours(state, slot);
  return wash.f < 0.5 ? wash.from : wash.to;
};

/** The colours it will wear once everything that was asked for is painted. */
export const wishedAt = (state: AppState, slot: number): Colours =>
  state.tint?.slot === slot ? state.tint.colours : ownColours(state, slot);

const WASH_SECONDS = 0.75;

/** The next change waits: the deck has gone on, or another colour was picked. */
const hurried = (state: AppState, wash: Wash): boolean =>
  restOf(state.deck) !== wash.slot || wishedAt(state, wash.slot).page !== wash.to.page;

const paintOn = (state: AppState, wash: Wash, dt: number): AppState => {
  const seconds = hurried(state, wash) ? SHORTEST : WASH_SECONDS;
  const f = state.calm ? 1 : approach(wash.f, 1, 1 / seconds, dt);
  const itsOwn = f >= 1 && wash.to.page === ownColours(state, wash.slot).page;
  return { ...state, wash: itsOwn ? null : { ...wash, f } };
};

/** The page that lies there alone. Null while one is painted over another. */
const restingPage = ({ from, to, f }: AppState['ground']): number | null => (f <= 0 ? from : f >= 1 ? to : null);

/** A visitor has picked a colour for this page, or has given it back. */
const paintAnew = (state: AppState): AppState => {
  const slot = restingPage(state.ground);
  if (slot === null || slot !== restOf(state.deck)) return state;
  const from = state.wash?.slot === slot ? state.wash.to : ownColours(state, slot);
  const to = wishedAt(state, slot);
  return from.page === to.page ? state : { ...state, wash: { slot, from, to, f: 0 } };
};

/** Once another page covers it, a page has its own colours again. */
const followDeck = (state: AppState, dt: number): AppState => {
  const { deck, wash, tint } = state;
  const ground = tickGround(state.ground, deck.pos.x, deck.target, dt);
  const page = restingPage(ground);
  const covered = (slot: number): boolean => page !== null && slot !== page;
  return {
    ...state,
    ground,
    wash: wash && covered(wash.slot) ? null : wash,
    tint: tint && covered(tint.slot) && tint.slot !== restOf(deck) ? null : tint,
  };
};

/**
 * Paints the page, one change of colour after the other and each to its end: first the opening scene, then a colour
 * from the palette, then the page of the folio the deck has gone to. So nothing is ever switched in a single frame.
 */
export const tickPage = (state: AppState, dt: number): AppState => {
  if (state.intro.brush < 1) return state;
  if (state.wash && state.wash.f < 1) return paintOn(state, state.wash, dt);
  const next = paintAnew(state);
  return next === state ? followDeck(state, dt) : next;
};

/** Every colour that was asked for is on the page. */
export const pageIsDone = (state: AppState): boolean => {
  const { wash, deck } = state;
  const worn = wash?.to ?? ownColours(state, restOf(deck));
  return (wash === null || wash.f >= 1) && worn.page === wishedAt(state, restOf(deck)).page;
};
