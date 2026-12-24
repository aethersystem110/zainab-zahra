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

/** Three dabs of a loaded brush, pulled to the left. */
const SHAPES = [
  'M4 25C2 14 14 7 30 6 48 5 64 9 71 17 75 23 70 32 58 36 42 40 24 41 13 36 8 34 5 30 4 25Z',
  'M3 21C5 11 20 6 38 8 55 9 72 12 72 22 72 32 55 37 38 36 26 36 21 40 12 36 5 32 2 27 3 21Z',
  'M5 28C3 18 13 9 27 8 41 6 52 5 63 10 73 14 74 25 67 32 57 40 38 37 25 39 14 40 7 36 5 28Z',
] as const;

/** Closer to the page than this, a dab needs a line around it to be seen. */
const FAINT = 0.13;

const dab = (pigment: Pigment, index: number, events: PaletteEvents): HTMLButtonElement => {
  const node = button('', { class: 'dab', 'aria-pressed': 'false', 'aria-label': `Paint the page ${pigment.name}` });
  node.style.setProperty('--dab', pigment.hex);
  node.dataset['hex'] = pigment.hex;
  node.append(drawing('0 0 76 44', SHAPES[index % SHAPES.length]!));
  node.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && events.onLook(pigment.hex));
  node.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && events.onLook(null));
  node.addEventListener('focus', () => node.matches(':focus-visible') && events.onLook(pigment.hex));
  node.addEventListener('blur', () => events.onLook(null));
  node.addEventListener('click', () => events.onPaint(pigment.hex));
  return node;
};

/** The colours a painting is made of, as dabs on the edge of the page. */
export const createPalette = (events: PaletteEvents): Palette => {
  const node = make('div', { class: 'palette', role: 'group', 'aria-label': 'Colours in this painting' });
  let slug = '';
  let ground = '';
  const show = (work: Work, page: string, painted: string | null): void => {
    if (work.slug === slug && page === ground) return;
    if (work.slug !== slug) node.replaceChildren(...work.pigments.map((p, i) => dab(p, i, events)));
    [slug, ground] = [work.slug, page];
    for (const child of node.querySelectorAll<HTMLElement>('.dab')) {
      const hex = child.dataset['hex']!;
      child.setAttribute('aria-pressed', String(hex === painted));
      toggle(child, 'data-faint', difference(parseHex(hex), parseHex(page)) < FAINT);
    }
  };
  return { node, show };
};
