import { factsLine } from '../../plugins/facts.ts';
import { frontWork, workInFront } from '../app/actions.ts';
import { coloursAt } from '../app/page.ts';
import { aboutOf, cornerOf, lifeRectOf } from '../app/scene.ts';
import { filtersFor, type AppState, type Filter } from '../app/state.ts';
import { lowered, scriptOf, type FolioDraw } from '../core/compose.ts';
import { groundIsStill, pageOf } from '../core/ground.ts';
import {
  crowdsText, deckRoom, framed, lineOf, openedPainting, pictureOn, roomsOf, type Frame,
} from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import { bankCardOutline, scaleBar } from '../core/measure.ts';
import { cornerPlace, type WordSheet } from '../core/name.ts';
import { pathOf } from '../core/routes.ts';
import { workAt } from '../core/sequence.ts';
import type { Site, Work } from '../core/types.ts';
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
  /** How high the text about her is in a window of this size. */
  readonly aboutHeight: (frame: Frame) => number;
}

export interface Contents {
  readonly works: readonly Work[];
  readonly site: Site;
  readonly sheet: WordSheet;
  readonly base: string;
}

/** The height of the scale with its distance from the lower edge of the window, in pixels. */
const SCALE_ROOM = 40;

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

/** A painting with its ruled lines, wherever it is on its way. */
const paintingOf = ({ picture }: FolioDraw, aspect: number, frame: Frame): Rect =>
  framed(picture, (lineOf(frame) * picture.w) / pictureOn(frame.folio, aspect, frame.head).w);

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The text ends where the painting begins, beside the deck or beside the opened painting with its ruled lines. */
const roomForText = ({ mode, frame }: AppState, { aspect }: Work): number =>
  mode === 'work' ? Math.min(roomsOf(frame).left, openedPainting(aspect, frame).x) : deckRoom(frame);

const markWindow = ({ stacked, low }: Frame): void => {
  toggle(document.documentElement, 'data-stacked', stacked);
  toggle(document.documentElement, 'data-low', low);
};

const markMode = (state: AppState, folios: readonly FolioDraw[], work: Work): void => {
  const root = document.documentElement;
  const front = frontOf(folios);
  if (root.dataset['mode'] !== state.mode) root.dataset['mode'] = state.mode;
  markWindow(state.frame);
  setStyle(root, '--room', `${Math.round(roomForText(state, work))}px`);
  // text would stand on an enlarged painting, so it leaves
  const enlarged = state.view.zoom > 1.02 || state.life.x > 0.1;
  toggle(root, 'data-crowded', Boolean(state.mode === 'work' && enlarged && front && crowdsText(front.picture, state.frame)));
  toggle(root, 'data-life', state.mode === 'work' && state.lifeSize);
  toggle(root, 'data-waiting', state.intro.brush < 0.5);
};

export const createInterface = (
  host: HTMLElement, { works, site, sheet, base }: Contents, events: InterfaceEvents,
): Interface => {
  const caption = createCaption();
  const menu = createMenu(filtersFor(works), pathOf({ view: 'about' }, base), events.onFilter);
  const palette = createPalette(events);
  const tools = createTools(events);
  const about = createAbout(site, events.onClose);
  const card = createBankCard(events.onPixelsPerMm);
  const close = button('Close', { class: 'close' });
  // her name is painted; this lies on top of it while it stands small in the corner
  const home = make('a', { class: 'home', href: base, 'data-home': true, 'aria-label': `${site.name}, all paintings` });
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
    ring, home, caption.node, menu.node, palette.node, tools.node, scale, close, card.node, about.node, peek, live,
  );
  let saying = 0;
  /** The text about her gets the keyboard as soon as it can be seen; a hidden one cannot take it. */
  let awaited = false;
  let before: AppState | null = null;

  /** Tells a screen reader what lies in front, once the deck has come to rest. */
  const announce = (state: AppState): void => {
    const work = workInFront(state);
    window.clearTimeout(saying);
    saying = window.setTimeout(() => setText(live, `${work.title}. ${factsLine(work)}`), 350);
  };

  const showPeek = (state: AppState, folios: readonly FolioDraw[]): void => {
    const folio = folios.find((f) => f.slot === state.liftSlot);
    const nearer = folio && lowered(folios, state).find((f) => f.slot === folio.slot - 1);
    toggle(peek, 'data-on', Boolean(nearer && (state.lifts.get(folio.slot) ?? 0) > 0.12));
    if (!nearer) return;
    setText(peek, state.works[folio.work]!.title);
    // beside the wider folio in front, at half the height of the strip that shows
    setStyle(peek, '--beside', `${(nearer.paper.x + nearer.paper.w + 18).toFixed(1)}px`);
    setStyle(peek, 'transform', `translateY(${((folio.paper.y + nearer.paper.y) / 2).toFixed(1)}px) translateY(-50%)`);
  };

  /** The scale hangs under the painting. Under a very large one it lies on it, at the edge of the window. */
  const showScale = (state: AppState, folios: readonly FolioDraw[]): void => {
    const { size, aspect } = workInFront(state);
    const folio = frontOf(folios);
    const on = Boolean(size && folio && state.mode === 'work' && state.open.x > 0.9 && !state.lifeSize);
    toggle(scale, 'hidden', !on);
    if (!on || !size || !folio) return;
    const { px, label } = scaleBar(folio.picture.w / size.width);
    const { y, h } = paintingOf(folio, aspect, state.frame);
    const lowest = state.frame.vh - SCALE_ROOM;
    setStyle(bar, 'width', `${px.toFixed(1)}px`);
    setText(length, label);
    setStyle(scale, 'top', `${Math.min(y + h + 2, lowest).toFixed(1)}px`);
    toggle(scale, 'data-over', y + h > lowest + 4);
  };

  const showHome = (state: AppState, folios: readonly FolioDraw[], slot: number): void => {
    const front = frontOf(folios);
    const place = cornerPlace(sheet, scriptOf(slot), state.frame);
    const covered = front !== undefined && overlap(place, front.picture);
    toggle(home, 'hidden', cornerOf(state) < 0.9 || covered);
    setStyle(home, 'left', `${place.x.toFixed(1)}px`);
    setStyle(home, 'top', `${place.y.toFixed(1)}px`);
    setStyle(home, 'width', `${place.w.toFixed(1)}px`);
    setStyle(home, 'height', `${place.h.toFixed(1)}px`);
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

  const showAbout = (state: AppState, folios: readonly FolioDraw[]): void => {
    const { back } = aboutOf(state);
    const folio = folios.find((f) => f.slot === state.turnedSlot);
    about.show(back, folio?.picture ?? back, state.turned.x, state.frame);
    awaited = awaited && state.mode === 'about';
    if (!awaited || about.node.hidden) return;
    awaited = false;
    about.node.focus({ preventScroll: true });
  };

  const showCard = (state: AppState): void => {
    const { vw, vh } = state.frame;
    const real = state.life.x > 0 ? lifeRectOf({ ...state, lifeShift: { x: 0, y: 0 } }, frontWork(state)) : null;
    card.show(real && bankCardOutline(real, state.pixelsPerMm, vw, vh), state.life.x);
  };

  const show = (state: AppState, folios: readonly FolioDraw[]): void => {
    const moving = !groundIsStill(state.ground, state.deck.pos.x);
    const slot = moving ? pageOf(state.ground) : Math.round(state.deck.pos.x);
    markMode(state, folios, works[workAt(state.sequence, slot)]!);
    colourPage(state, slot);
    showWork(state, slot);
    showPeek(state, folios);
    showScale(state, folios);
    showHome(state, folios, slot);
    showRing(folios);
    showAbout(state, folios);
    showCard(state);
    if (before && frontWork(before) !== frontWork(state)) announce(state);
    before = state;
  };

  return {
    show,
    focusOpened: (state) => {
      awaited = state.mode === 'about';
      if (awaited) showAbout(state, []);
      else close.focus({ preventScroll: true });
    },
    aboutHeight: (frame) => {
      markWindow(frame);
      return about.heightIn(frame);
    },
  };
};
