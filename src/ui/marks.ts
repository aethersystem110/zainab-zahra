import type { AppState } from '../app/state.ts';
import { frontFolio, roomForText } from '../app/words.ts';
import type { FolioDraw } from '../core/compose.ts';
import { crowdsText, type Frame, type Piece } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import type { Colours } from '../core/types.ts';
import { setStyle, toggle } from './dom.ts';

/** What the style sheet has to know about the whole page. */

export const markColours = ({ page, name, ink }: Colours): void => {
  const root = document.documentElement;
  setStyle(root, '--page', page);
  setStyle(root, '--name', name);
  setStyle(root, '--ink', ink);
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (theme && theme.content !== page) theme.content = page;
};

export const markWindow = ({ stacked, low }: Frame): void => {
  toggle(document.documentElement, 'data-stacked', stacked);
  toggle(document.documentElement, 'data-low', low);
};

export const markMode = (state: AppState, folios: readonly FolioDraw[], piece: Piece): void => {
  const root = document.documentElement;
  const front = frontFolio(folios);
  if (root.dataset['mode'] !== state.mode) root.dataset['mode'] = state.mode;
  markWindow(state.frame);
  setStyle(root, '--room', `${Math.round(roomForText(state, piece))}px`);
  // text would stand on an enlarged painting, so it leaves
  const enlarged = state.view.zoom > 1.02 || state.life.x > 0.1;
  toggle(root, 'data-crowded', Boolean(state.mode === 'work' && enlarged && front && crowdsText(front.picture, piece.lengths, state.frame)));
  // until the painting has left the place of the buttons again, so that they never go out of sight in between
  toggle(root, 'data-life', state.mode === 'work' && (state.lifeSize || state.life.x > 0.1));
  toggle(root, 'data-waiting', state.intro.brush < 0.5);
};

/** Cuts the words out where a painting lies on them. host covers the whole window. */
export const coverWords = (host: HTMLElement, { vw, vh }: Frame, over: Rect | null): void => {
  const [x, y, w, h] = over ? [over.x, over.y, over.w, over.h].map((n) => n.toFixed(1)) : [];
  setStyle(host, 'clip-path', over ? `path(evenodd, "M0 0H${vw}V${vh}H0ZM${x} ${y}h${w}v${h}h-${w}Z")` : '');
};
