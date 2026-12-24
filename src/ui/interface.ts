import { factsLine } from '../../plugins/facts.ts';
import { frontWork, workInFront } from '../app/actions.ts';
import { coloursAt, lifeRectOf } from '../app/scene.ts';
import type { AppState, Filter } from '../app/state.ts';
import { scriptOf, type FolioDraw } from '../core/compose.ts';
import { groundIsStill, pageOf } from '../core/ground.ts';
import { backOfFolio, crowdsText, deckRoom, roomsOf } from '../core/layout.ts';
import { bankCardOutline, scaleBar } from '../core/measure.ts';
import { pathOf } from '../core/routes.ts';
import { workAt } from '../core/sequence.ts';
import type { Site } from '../core/types.ts';
import { createAbout } from './about.ts';
import { createCaption } from './caption.ts';
import { button, make, setStyle, setText, toggle } from './dom.ts';
import { createBankCard } from './lifesize.ts';
import { createMenu } from './menu.ts';
import { createPalette, type PaletteEvents } from './palette.ts';
import { createTools, type ToolEvents } from './tools.ts';

export interface InterfaceEvents extends PaletteEvents, ToolEvents {
  readonly onFilter: (filter: Filter) => void;
  readonly onClose: () => void;
  readonly onPixelsPerMm: (value: number) => void;
}

export interface Interface {
  readonly show: (state: AppState, folios: readonly FolioDraw[]) => void;
  /** Where the keyboard goes when a painting or the text about her opens. */
  readonly focusOpened: (state: AppState) => void;
  readonly refresh: () => void;
}

const colourPage = (state: AppState, slot: number): void => {
  const { page, name, ink } = coloursAt(state, slot);
  const root = document.documentElement;
  setStyle(root, '--page', page);
  setStyle(root, '--name', name);
  setStyle(root, '--ink', ink);
  const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (theme && theme.content !== page) theme.content = page;
};

const frontOf = (folios: readonly FolioDraw[]): FolioDraw | undefined => folios.find((f) => Math.abs(f.depth) < 0.5);

/** The text beside the deck ends where the front folio begins, or the opened painting, or the text about her. */
const roomForText = ({ mode, frame }: AppState): number =>
  mode === 'work' ? roomsOf(frame).left : mode === 'about' ? backOfFolio(frame).x : deckRoom(frame);

const markMode = (state: AppState, folios: readonly FolioDraw[]): void => {
  const root = document.documentElement;
  const front = frontOf(folios);
  if (root.dataset['mode'] !== state.mode) root.dataset['mode'] = state.mode;
  toggle(root, 'data-stacked', state.frame.stacked);
  toggle(root, 'data-low', state.frame.low);
  setStyle(root, '--room', `${Math.round(roomForText(state))}px`);
  // text would stand on an enlarged painting, so it leaves
  const enlarged = state.view.zoom > 1.02 || state.life.x > 0.1;
  toggle(root, 'data-crowded', Boolean(state.mode === 'work' && enlarged && front && crowdsText(front.picture, state.frame)));
  toggle(root, 'data-life', state.mode === 'work' && state.lifeSize);
  toggle(root, 'data-waiting', state.intro.brush < 0.5);
};

export const createInterface = (host: HTMLElement, site: Site, base: string, events: InterfaceEvents): Interface => {
  const caption = createCaption();
  const menu = createMenu(pathOf({ view: 'about' }, base), events.onFilter);
  const palette = createPalette(events);
  const tools = createTools(events);
  const about = createAbout(site, events.onClose);
  const card = createBankCard(events.onPixelsPerMm);
  const close = button('Close', { class: 'close' });
  const peek = make('p', { class: 'peek', 'aria-hidden': 'true' });
  const bar = make('span', { class: 'bar' });
  const length = make('span');
  const scale = make('p', { class: 'scale' }, bar, length);
  const live = make('p', { class: 'sr', 'aria-live': 'polite' });
  const ring = make('div', { class: 'ring', 'aria-hidden': 'true' });
  close.addEventListener('click', events.onClose);
  // so that a screen reader can jump to the words about the painting
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'The painting on top');
  host.replaceChildren(
    ring, caption.node, menu.node, palette.node, tools.node, scale, close, card.node, about.node, peek, live,
  );
  let saying = 0;
  let last: readonly [AppState, readonly FolioDraw[]] | null = null;

  /** Tells a screen reader what lies in front, once the deck has come to rest. */
  const announce = (state: AppState): void => {
    const work = workInFront(state);
    window.clearTimeout(saying);
    saying = window.setTimeout(() => setText(live, `${work.title}. ${factsLine(work)}`), 350);
  };

  const showPeek = (state: AppState, folios: readonly FolioDraw[]): void => {
    const lift = state.lift;
    const folio = lift && folios.find((f) => f.slot === lift.slot);
    const on = Boolean(folio && lift.slot === state.liftSlot && lift.amount > 0.12);
    toggle(peek, 'data-on', on);
    if (!folio) return;
    setText(peek, state.works[folio.work]!.title);
    const y = folio.paper.y + state.frame.step * 0.5;
    setStyle(peek, 'transform', `translate(${(folio.paper.x + folio.paper.w + 18).toFixed(1)}px, ${y.toFixed(1)}px)`);
  };

  const showScale = (state: AppState, folios: readonly FolioDraw[]): void => {
    const size = workInFront(state).size;
    const folio = frontOf(folios);
    const on = Boolean(size && folio && state.mode === 'work' && state.open.x > 0.9 && !state.lifeSize);
    toggle(scale, 'hidden', !on);
    if (!on || !size || !folio) return;
    const { px, label } = scaleBar(folio.picture.w / size.width);
    setStyle(bar, 'width', `${px.toFixed(1)}px`);
    setText(length, label);
  };

  const showRing = (folios: readonly FolioDraw[]): void => {
    const front = frontOf(folios);
    if (!front) return;
    const { x, y, w, h } = front.picture;
    setStyle(ring, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
    setStyle(ring, 'width', `${w.toFixed(1)}px`);
    setStyle(ring, 'height', `${h.toFixed(1)}px`);
  };

  const showWork = (state: AppState, slot: number): void => {
    const work = state.works[workAt(state.sequence, slot)]!;
    const moving = !state.calm && state.intro.brush >= 0.5;
    caption.show(work, pathOf({ view: 'work', slug: work.slug }, base), state.mode === 'work', moving);
    caption.node.dataset['script'] = scriptOf(slot);
    menu.show(state.nextFilter ?? state.filter, state.mode === 'about');
    palette.show(work, coloursAt(state, slot).page, state.tint?.slot === slot ? state.tint.colours.page : null);
    tools.show(work, state.lifeSize);
  };

  const show = (state: AppState, folios: readonly FolioDraw[]): void => {
    const before = last?.[0];
    last = [state, folios];
    const moving = !groundIsStill(state.ground, state.deck.pos.x);
    const slot = moving ? pageOf(state.ground) : Math.round(state.deck.pos.x);
    markMode(state, folios);
    colourPage(state, slot);
    showWork(state, slot);
    showPeek(state, folios);
    showScale(state, folios);
    showRing(folios);
    about.show(backOfFolio(state.frame), state.turned.x, state.frame);
    const { vw, vh } = state.frame;
    const real = state.life.x > 0 ? lifeRectOf({ ...state, lifeShift: { x: 0, y: 0 } }, frontWork(state)) : null;
    card.show(real && bankCardOutline(real, state.pixelsPerMm, vw, vh), state.life.x);
    if (before && frontWork(before) !== frontWork(state)) announce(state);
  };

  return {
    show,
    focusOpened: (state) => (state.mode === 'about' ? about.node : close).focus({ preventScroll: true }),
    refresh: () => last && show(...last),
  };
};
