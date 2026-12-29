import { spokenText } from '../../plugins/facts.ts';
import { frontWork, pieceInFront, workInFront } from '../app/actions.ts';
import { aboutOf, lifeRectOf, pageUnder, type PageUnder } from '../app/scene.ts';
import { filtersFor, type AppState, type Filter } from '../app/state.ts';
import { frontFolio, overWords, paintingOf } from '../app/words.ts';
import { lowered, scriptOf, type FolioDraw } from '../core/compose.ts';
import { edgeOf, placeOfClose, placeOfWords, topLineOf, topOfDabs, type Frame } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import { bankCardOutline, scaleBar } from '../core/measure.ts';
import { placeOfName, type WordSheet } from '../core/name.ts';
import { pathOf } from '../core/routes.ts';
import { workAt } from '../core/sequence.ts';
import type { Site, Work } from '../core/types.ts';
import { createAbout } from './about.ts';
import { createCaption } from './caption.ts';
import { button, make, setStyle, setText, toggle } from './dom.ts';
import { createBankCard } from './lifesize.ts';
import { coverWords, markColours, markMode, markWindow } from './marks.ts';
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

/** The title of a folio further back: how far beside the pile it stands, and how much room it needs at least, in pixels. */
const PEEK = { away: 18, least: 96 } as const;

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const createInterface = (
  host: HTMLElement, { works, site, sheet, base }: Contents, events: InterfaceEvents,
): Interface => {
  const caption = createCaption();
  const menu = createMenu(filtersFor(works), pathOf({ view: 'about' }, base), events.onFilter);
  const palette = createPalette(events);
  const tools = createTools(events);
  const about = createAbout(site, works, events.onClose);
  const card = createBankCard(events.onPixelsPerMm);
  const close = button('Close', { class: 'close' });
  // her name is painted; this lies on top of it where it leads somewhere
  const home = make('a', { class: 'home', href: base, 'data-home': true, 'aria-label': `${site.name}, all paintings` });
  const peek = make('p', { class: 'peek', 'aria-hidden': 'true' });
  const bar = make('span', { class: 'bar' });
  const length = make('span');
  const scale = make('p', { class: 'scale' }, bar, length);
  const live = make('p', { class: 'sr', 'aria-live': 'polite' });
  const ring = make('div', { class: 'ring', 'aria-hidden': 'true' });
  close.addEventListener('click', events.onClose);
  // Safari shows that a button is pressed only where someone listens for fingers
  host.addEventListener('touchstart', () => undefined, { passive: true });
  // so that a screen reader can jump to the words about the painting
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'The painting on top');
  host.replaceChildren(
    ring, close, home, caption.node, menu.node, palette.node, tools.node, scale, card.node, about.node, peek, live,
  );
  let saying = 0;
  /** The text about her gets the keyboard as soon as it can be seen; a hidden one cannot take it. */
  let awaited = false;
  let before: AppState | null = null;

  /** Tells a screen reader what lies in front, once the deck has come to rest, and more about it once it is opened. */
  const announce = (state: AppState): void => {
    const work = workInFront(state);
    window.clearTimeout(saying);
    saying = window.setTimeout(() => setText(live, spokenText(work, state.mode === 'work')), 350);
  };

  const showPeek = (state: AppState, folios: readonly FolioDraw[]): void => {
    const folio = folios.find((f) => f.slot === state.liftSlot);
    const nearer = folio && lowered(folios, state).find((f) => f.slot === folio.slot - 1);
    // the pile of a narrow window leaves no room for words
    const hasRoom = nearer && nearer.paper.x - PEEK.away - edgeOf(state.frame.vw) >= PEEK.least * state.frame.text;
    toggle(peek, 'data-on', Boolean(hasRoom && (state.lifts.get(folio!.slot) ?? 0) > 0.12));
    if (!nearer) return;
    setText(peek, state.works[folio.work]!.title);
    // on the side where her name is not, beside the wider folio in front, at half the height of the strip that shows
    setStyle(peek, '--beside', `${(state.frame.vw - nearer.paper.x + PEEK.away).toFixed(1)}px`);
    setStyle(peek, 'transform', `translateY(${((folio.paper.y + nearer.paper.y) / 2).toFixed(1)}px) translateY(-50%)`);
  };

  /** The scale hangs under the painting. Under a very large one it lies on it, at the edge of the window. */
  const showScale = (state: AppState, folios: readonly FolioDraw[]): void => {
    const { size, aspect } = workInFront(state);
    const folio = frontFolio(folios);
    // it measures a painting that lies there, not one on its way
    const lies = folio && Math.abs(folio.depth) < 0.001 && state.mode === 'work' && state.open.x > 0.9 && !state.lifeSize;
    toggle(scale, 'data-off', !size || !lies);
    if (!size || !lies) return;
    const { px, label } = scaleBar(folio.picture.w / size.width);
    const { y, h } = paintingOf(folio, aspect, state.frame);
    const lowest = state.frame.vh - SCALE_ROOM - state.frame.safe.bottom;
    setStyle(bar, 'width', `${px.toFixed(1)}px`);
    setText(length, label);
    setStyle(scale, 'top', `${Math.min(y + h + 2, lowest).toFixed(1)}px`);
    toggle(scale, 'data-over', y + h > lowest + 4);
  };

  const showHome = (state: AppState, folios: readonly FolioDraw[], slot: number): void => {
    const front = frontFolio(folios);
    const place = placeOfName(sheet, scriptOf(slot), state.frame);
    const covered = front !== undefined && overlap(place, front.picture);
    toggle(home, 'hidden', state.mode === 'deck' || covered);
    setStyle(home, 'left', `${place.x.toFixed(1)}px`);
    setStyle(home, 'top', `${place.y.toFixed(1)}px`);
    setStyle(home, 'width', `${place.w.toFixed(1)}px`);
    setStyle(home, 'height', `${place.h.toFixed(1)}px`);
  };

  const showRing = (folios: readonly FolioDraw[]): void => {
    const front = frontFolio(folios);
    if (!front) return;
    const { x, y, w, h } = front.picture;
    setStyle(ring, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
    setStyle(ring, 'width', `${w.toFixed(1)}px`);
    setStyle(ring, 'height', `${h.toFixed(1)}px`);
  };

  const showWork = (state: AppState, { slot, colours }: PageUnder): void => {
    const work = state.works[workAt(state.sequence, slot)]!;
    const moving = !state.calm && state.intro.brush >= 0.5;
    caption.show(work, pathOf({ view: 'work', slug: work.slug }, base), state.mode === 'work', moving);
    caption.node.dataset['script'] = scriptOf(slot);
    menu.show(state.nextFilter ?? state.filter, state.mode === 'about');
    palette.show(work, colours.page, state.tint?.slot === slot ? state.tint.colours.page : null);
    toggle(palette.node, 'data-off', !state.frame.stacked && topOfDabs(state.frame, work.pigments.length) === null);
    tools.show(work, state.lifeSize);
  };

  const showAbout = (state: AppState, folios: readonly FolioDraw[]): void => {
    const back = aboutOf(state);
    const folio = folios.find((f) => f.slot === state.turnedSlot);
    about.show(back, folio?.picture ?? back, state.turned.x, state.frame);
    awaited = awaited && state.mode === 'about';
    if (!awaited || about.node.hidden) return;
    awaited = false;
    about.node.focus({ preventScroll: true });
  };

  const showCard = (state: AppState): void => {
    const real = state.life.x > 0 ? lifeRectOf({ ...state, lifeShift: { x: 0, y: 0 } }, frontWork(state)) : null;
    const outline = real && bankCardOutline(real, state.pixelsPerMm, state.frame);
    // the short side of a card lies where the words about the painting stand
    toggle(document.documentElement, 'data-short-card', Boolean(outline?.short && state.lifeSize));
    card.show(outline, state.life.x);
  };

  /** The keyboard leaves what goes out of sight for something that stays. app.css says with --away what goes. */
  const keepKeyboard = ({ mode, lifeSize }: AppState): void => {
    const part = [...host.children].find((child) => child.contains(document.activeElement));
    if (mode !== 'work' || !part || part === close) return;
    if (part === card.node && !lifeSize) tools.focusLifeSize();
    else if (part.hasAttribute('hidden') || getComputedStyle(part).getPropertyValue('--away')) close.focus({ preventScroll: true });
  };

  const show = (state: AppState, folios: readonly FolioDraw[]): void => {
    const read = state.mode === 'work' ? pieceInFront(state).lengths : undefined;
    const under = pageUnder(state, folios, placeOfWords(state.frame, read));
    const piece = state.pieces[workAt(state.sequence, under.slot)]!;
    markMode(state, folios, piece);
    markColours(under.colours);
    coverWords(host, state.frame, overWords(state, folios, piece));
    // the strokes reach the top of the window at another moment than the bottom
    setStyle(close, '--ink', pageUnder(state, folios, placeOfClose(state.frame)).colours.ink);
    setStyle(close, '--first-line', `${topLineOf(state.frame).toFixed(1)}px`);
    showWork(state, under);
    showPeek(state, folios);
    showScale(state, folios);
    showHome(state, folios, under.slot);
    showRing(folios);
    showAbout(state, folios);
    showCard(state);
    keepKeyboard(state);
    const isOpening = state.mode === 'work' && before?.mode !== 'work';
    if (before && (isOpening || frontWork(before) !== frontWork(state))) announce(state);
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
