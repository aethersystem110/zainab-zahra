import { difference, parseHex } from '../core/colour.ts';
import type { Pigment, Work } from '../core/types.ts';
import { button, drawing, make, toggle } from './dom.ts';

export interface Palette {
  readonly node: HTMLElement;
  /** page: the colour the dabs lie on. painted: the dab that gave the page its colour, if one did. */
  readonly show: (work: Work, page: string, painted: string | null) => void;
}

export interface PaletteEvents {
  /** The pointer rests on a colour, or has left it. */
  readonly onLook: (hex: string | null) => void;
  /** The colour becomes the page, or gives the page back. */
  readonly onPaint: (hex: string) => void;
}

/** Five strokes of a loaded brush, pulled to the left until the brush runs dry. */
const SHAPES = [
  'M73.6 25.9C74.5 22.7 73.6 15.6 71.3 12.8C69 9.9 64.3 9.6 59.8 9C55.4 8.4 49.1 8.6 44.6 9.2C40 9.8 35.1 9.7 32.6 12.5C30.1 15.3 28.9 22.9 29.6 26.2C30.3 29.5 33.3 31.1 36.9 32.4C40.5 33.6 46.3 33.9 51.1 33.8C55.9 33.7 61.8 33.3 65.6 32C69.3 30.7 72.6 29.1 73.6 25.9ZM53.9 8.6C38 9.5 21.3 11.7 8.6 14.8C18.5 14.8 35.8 13.7 53.9 12.6ZM53.9 10.9C40.1 11.6 25.5 13.6 14.5 16.8C23.1 17.5 38.1 17 53.9 16.1ZM53.9 14C36.5 14.9 18 17.2 4.1 20.7C15.1 20.9 34 19.8 53.9 18.8ZM53.9 17.1C39.5 17.6 24.3 19.4 12.7 22.2C21.8 22.8 37.4 22.3 53.9 21.6ZM53.9 20.2C37.2 20.8 19.5 22.7 6.2 25.7C16.7 25.9 34.8 25.1 53.9 24.4ZM53.9 22.6C40.7 22.9 26.7 24.3 16.1 27.1C24.5 28.2 38.8 28.2 53.9 27.8ZM53.9 26C35.8 26.4 16.6 28.3 2.1 31.5C13.5 31.7 33.2 30.9 53.9 30.3ZM53.9 29.4C40.8 29.4 26.9 30.4 16.4 32.3C24.7 32.9 38.9 32.9 53.9 32.7Z',
  'M72.6 27.5C73.4 24.5 72.7 18.3 70.9 15.9C69.1 13.5 65.3 13.6 61.8 13.1C58.3 12.6 53.3 12.4 49.8 12.7C46.2 13.1 42.3 12.9 40.3 15.2C38.3 17.5 37.4 23.4 37.9 26.4C38.5 29.4 40.8 31.8 43.7 33.1C46.5 34.5 51.1 34.4 54.9 34.5C58.7 34.6 63.4 35 66.4 33.8C69.3 32.7 71.9 30.5 72.6 27.5ZM57.1 12.8C46.6 12.9 35.4 13.2 27 14.1C33.6 15.7 45.1 16.6 57.1 16.5ZM57.1 15.1C43.3 15 28.8 15 17.7 15.8C26.4 18.3 41.4 19.9 57.1 20.1ZM57.1 18.4C44.3 18.3 30.8 18.2 20.5 18.8C28.6 20.9 42.5 22.4 57.1 22.6ZM57.1 20.9C46.9 20.8 36.1 21 28 22.2C34.4 24.4 45.5 25.8 57.1 26ZM57.1 24.3C43.3 23.9 28.6 23.4 17.5 23.7C26.2 26.2 41.3 28.1 57.1 28.6ZM57.1 27.2C42.8 26.6 27.7 26 16.3 26.3C25.3 28.9 40.8 31 57.1 31.6ZM57.1 30.5C48.5 30.1 39.4 29.9 32.5 30.5C37.9 32.4 47.3 33.7 57.1 34.2Z',
  'M69.7 25.3C70.4 22.1 69.7 15.4 67.9 13C66.1 10.6 62.5 11.4 59.1 11.1C55.6 10.7 50.8 10.4 47.3 11.1C43.8 11.7 40 12.5 38 15C36.1 17.5 35.1 23.3 35.7 26.1C36.2 29 38.6 30.8 41.3 32.2C44.1 33.6 48.6 34.5 52.3 34.5C56 34.5 60.6 33.7 63.5 32.2C66.4 30.6 68.9 28.5 69.7 25.3ZM54.5 10.8C40.7 11.6 26.1 12 15 12.5C23.7 14.3 38.7 15.1 54.5 14.3ZM54.5 13.1C35.9 13.8 16.3 13.3 1.4 12.8C13.1 15.6 33.2 17.4 54.5 16.8ZM54.5 15.6C37.3 16.1 19.2 15.9 5.5 15.6C16.3 18.1 34.9 19.7 54.5 19.2ZM54.5 18C37.7 18.4 19.9 18.1 6.4 17.9C17 20.4 35.3 22 54.5 21.6ZM54.5 20.4C42.4 20.8 29.5 21 19.8 21.7C27.5 23.4 40.6 24.4 54.5 24ZM54.5 22.9C43.2 23.2 31.3 23.4 22.3 24C29.4 25.7 41.6 26.6 54.5 26.3ZM54.5 24.8C39.2 25.1 23 24.9 10.8 25C20.4 27.6 37 29.3 54.5 29.1ZM54.5 27.5C38.3 27.7 21.2 27.1 8.3 26.8C18.4 29.4 36 31.3 54.5 31.2ZM54.5 30.1C39.2 30.2 23.1 29.7 10.9 29.3C20.5 31.7 37 33.4 54.5 33.4Z',
  'M74.6 25.9C75.5 22.5 74.6 15 72.3 12C70 8.9 65.2 8 60.8 7.6C56.3 7.2 50 8.7 45.4 9.6C40.9 10.4 35.9 9.9 33.4 12.7C30.9 15.6 29.7 23.1 30.4 26.7C31.1 30.3 34.1 32.7 37.7 34.1C41.3 35.6 47.2 35.8 52 35.6C56.8 35.3 62.8 34.1 66.5 32.5C70.3 30.9 73.6 29.3 74.6 25.9ZM54.8 8.9C41.8 9.8 28 11 17.6 12.7C25.8 13.8 39.9 13.8 54.8 12.7ZM54.8 11.3C43.7 12.1 32 13.4 23.1 15.6C30.1 17.2 42.1 17.5 54.8 16.6ZM54.8 14.4C44.8 15 34.2 16.2 26.1 18.4C32.4 20.1 43.3 20.5 54.8 19.8ZM54.8 17.6C43.8 18.1 32.1 19.2 23.3 21.2C30.2 23 42.2 23.5 54.8 22.9ZM54.8 21C41.9 21.5 28.2 22.4 17.8 24C25.9 25.7 40 26.3 54.8 25.8ZM54.8 23.7C38.5 24.2 21.2 25 8.2 26.7C18.5 28.9 36.2 29.9 54.8 29.4ZM54.8 26.9C44.5 27.1 33.7 27.9 25.5 29.7C31.9 31.7 43.1 32.7 54.8 32.5ZM54.8 30.8C39.3 31.1 23 31.4 10.6 32.4C20.3 34.2 37.1 35.1 54.8 34.9Z',
  'M71.6 28.5C72.4 25.9 71.6 19.7 69.8 17.1C67.9 14.5 64 14 60.4 12.8C56.7 11.7 51.5 10.2 47.8 10.2C44.1 10.1 40 10.5 38 12.7C35.9 14.9 34.9 20.6 35.5 23.4C36.1 26.1 38.5 27.7 41.5 29.3C44.4 30.9 49.2 32.2 53.2 32.8C57.1 33.4 62 33.5 65.1 32.8C68.2 32.1 70.9 31.1 71.6 28.5ZM55.5 11.6C38.8 10.2 21.2 10.2 7.9 11.8C18.4 13 36.5 14.1 55.5 15.6ZM55.5 14C39.6 12.6 22.8 12.6 10.1 14.3C20.1 15.9 37.3 17.3 55.5 18.8ZM55.5 16.9C43.3 15.7 30.4 15.6 20.7 17C28.4 18.8 41.6 20.3 55.5 21.6ZM55.5 19.8C39 18.2 21.7 17.9 8.5 19.4C18.9 21 36.7 22.5 55.5 24.3ZM55.5 22.7C38.9 20.9 21.4 20.5 8.2 21.9C18.6 23.6 36.6 25.2 55.5 27.1ZM55.5 25.3C41.9 23.7 27.5 23.2 16.6 24.5C25.2 26.5 39.9 28.4 55.5 30.2ZM55.5 28.7C43.5 27.1 30.9 26.4 21.3 27.2C28.8 28.9 41.8 30.7 55.5 32.4Z',
] as const;

/** Closer to the page than this, a dab needs a line around it to be seen. */
const FAINT = 0.13;

const dab = (pigment: Pigment, index: number, events: PaletteEvents): HTMLButtonElement => {
  const node = button('', { class: 'dab', 'aria-pressed': 'false', 'aria-label': `Paint the page ${pigment.name}` });
  node.style.setProperty('--dab', pigment.hex);
  node.dataset['hex'] = pigment.hex;
  node.append(drawing('0 0 76 44', SHAPES[index % SHAPES.length]!));
  node.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && events.onLook(pigment.hex));
  node.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && events.onLook(null));
  node.addEventListener('focus', () => node.matches(':focus-visible') && events.onLook(pigment.hex));
  node.addEventListener('blur', () => events.onLook(null));
  node.addEventListener('click', () => events.onPaint(pigment.hex));
  return node;
};

/** A finger that rests on a dab for this long wants to look, and to paint only if it is lifted soon after that. */
const [REST_MS, SLOW_TAP_MS] = [250, 600] as const;

/**
 * A finger cannot hover. So once it has rested on a dab, the painting shows the colour under it, also when it goes on
 * to another one. A finger that moves at once means the deck, see `listenToWords` in pointer.ts.
 */
const listenToFinger = (node: HTMLElement, onLook: PaletteEvents['onLook']): void => {
  let timer = 0;
  let since = 0;
  let held: HTMLElement | null = null;
  let isLooking = false;
  let looked = false;
  const look = (x: number, y: number): void => {
    const now = document.elementFromPoint(x, y)?.closest<HTMLElement>('.dab') ?? null;
    isLooking = true;
    if (now === held) return;
    looked ||= held !== null;
    held?.removeAttribute('data-held');
    now?.setAttribute('data-held', '');
    held = now;
    onLook(now?.dataset['hex'] ?? null);
  };
  const end = ({ type }: Event): void => {
    window.clearTimeout(timer);
    if (!isLooking) return;
    isLooking = false;
    looked ||= type !== 'pointerup' || performance.now() - since > SLOW_TAP_MS;
    held?.removeAttribute('data-held');
    held = null;
    onLook(null);
  };
  node.addEventListener('pointerdown', ({ pointerType, isPrimary, clientX: x, clientY: y }) => {
    if (pointerType !== 'touch' || !isPrimary) return;
    [since, looked] = [performance.now(), false];
    timer = window.setTimeout(look, REST_MS, x, y);
  });
  node.addEventListener('pointermove', (e) => {
    if (!isLooking) return;
    // the deck stays where it is
    e.stopPropagation();
    look(e.clientX, e.clientY);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, end);
  // lifting the finger after a look is no tap; a click from the keyboard has no detail
  node.addEventListener('click', (e) => looked && e.detail > 0 && e.stopPropagation(), true);
};

/** The colours a painting is made of, as dabs on the edge of the page. */
export const createPalette = (events: PaletteEvents): Palette => {
  const node = make('div', { class: 'palette', role: 'group', 'aria-label': 'Colours in this painting' });
  listenToFinger(node, events.onLook);
  let slug = '';
  let ground = '';
  let isPlacing = false;
  const quietly: PaletteEvents = { ...events, onLook: (hex) => { if (!isPlacing) events.onLook(hex); } };
  /** The keyboard stays at its place among the dabs, but nobody asked for that colour of the next painting yet. */
  const refill = (work: Work): void => {
    const place = [...node.children].findIndex((child) => child === document.activeElement);
    const dabs = work.pigments.map((p, i) => dab(p, i, quietly));
    isPlacing = true;
    node.replaceChildren(...dabs);
    if (place >= 0) dabs[Math.min(place, dabs.length - 1)]?.focus({ preventScroll: true });
    isPlacing = false;
  };
  const show = (work: Work, page: string, painted: string | null): void => {
    if (work.slug === slug && page === ground) return;
    if (work.slug !== slug) refill(work);
    [slug, ground] = [work.slug, page];
    for (const child of node.querySelectorAll<HTMLElement>('.dab')) {
      const hex = child.dataset['hex']!;
      child.setAttribute('aria-pressed', String(hex === painted));
      toggle(child, 'data-faint', difference(parseHex(hex), parseHex(page)) < FAINT);
    }
  };
  return { node, show };
};
