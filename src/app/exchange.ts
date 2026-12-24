import { goTo, restOf } from '../core/deck.ts';
import { seenOf } from '../core/ground.ts';
import { refilter, workAt } from '../core/sequence.ts';
import { setOf, type AppState } from './state.ts';

/** The slots whose works a visitor would recognise: those before the pile, and those whose pages lie on the ground. */
const seenSlots = ({ deck, ground }: AppState): readonly number[] =>
  [...new Set([...seenOf(ground), Math.floor(deck.pos.x), Math.round(deck.pos.x)])];

/**
 * The works of the deck are exchanged for those of the filter that was picked. Whoever turns the deck does this first,
 * so that the folios on their way are already the new ones.
 */
export const exchanged = (state: AppState): AppState => {
  if (!state.nextFilter) return state;
  const rest = restOf(state.deck);
  const { seq, front } = refilter(state.sequence, setOf(state.works, state.nextFilter), rest, seenSlots(state));
  return {
    ...state,
    filter: state.nextFilter,
    nextFilter: null,
    sequence: seq,
    deck: front === rest ? state.deck : goTo(state.deck, front),
    detail: new Map([...state.detail].filter(([slot]) => workAt(seq, slot) === workAt(state.sequence, slot))),
  };
};
