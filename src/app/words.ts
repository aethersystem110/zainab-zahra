import type { FolioDraw } from '../core/compose.ts';
import {
  deckRoom, framed, lineOf, mountedAt, openedPainting, paintingAt, roomsOf, wordsFrom, type Frame, type Piece,
} from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import type { AppState } from './state.ts';

/** What lies around and over the words on the page. */

export const frontFolio = (folios: readonly FolioDraw[]): FolioDraw | undefined => folios.find((f) => Math.abs(f.depth) < 0.5);

/** A painting with its ruled lines, wherever it is on its way. */
export const paintingOf = ({ picture }: FolioDraw, aspect: number, frame: Frame): Rect =>
  framed(picture, (lineOf(frame) * picture.w) / mountedAt(frame, aspect).w);

/** The text ends where the painting begins, beside the deck or beside the opened painting with its ruled lines. */
export const roomForText = ({ mode, frame }: AppState, piece: Piece): number =>
  mode === 'work'
    ? Math.min(roomsOf(frame).left, openedPainting(piece, frame).x)
    : Math.min(deckRoom(frame), paintingAt(frame, piece.aspect).x);

/** The sheet that lies nearest to us while it leaves, comes back or is pulled away by a finger. */
const passing = ({ open, pulled, works, frame }: AppState, folios: readonly FolioDraw[]): Rect | null => {
  const inHand = pulled.x !== 0 || pulled.y !== 0;
  const [folio] = folios.filter(({ depth }) => depth > -1 && depth < (inHand ? 0.5 : -0.01)).slice(-1);
  if (!folio) return null;
  return open.x > 0.5 ? paintingOf(folio, works[folio.work]!.aspect, frame) : folio.paper;
};

/**
 * The words lie on the page, and a painting on its way passes in front of them: it covers the old ones and uncovers
 * the new ones. This is where it lies on them, or null. piece: the painting they tell about.
 */
export const overWords = (state: AppState, folios: readonly FolioDraw[], piece: Piece): Rect | null => {
  const { mode, frame } = state;
  const sheet = passing(state, folios);
  if (!sheet) return null;
  const room = roomForText(state, piece);
  const reaches = frame.stacked
    ? sheet.y + sheet.h > wordsFrom(frame, mode === 'work' ? piece.lengths : undefined)
    : sheet.x < room || sheet.x + sheet.w > frame.vw - room;
  return reaches ? sheet : null;
};
