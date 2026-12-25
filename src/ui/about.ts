import { aboutText, contactLinks } from '../../plugins/facts.ts';
import { backWidth, type Frame } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import { eyeOf } from '../render/shaders/card.ts';
import type { Site, Work } from '../core/types.ts';
import { button, make, setStyle, toggle } from './dom.ts';

export interface About {
  readonly node: HTMLElement;
  /** How high the text is in this window. */
  readonly heightIn: (frame: Frame) => number;
  /** picture: where the painting on the other side is drawn while the folio turns. */
  readonly show: (at: Rect, picture: Rect, amount: number, frame: Frame) => void;
}

const middleOf = ({ x, y, w, h }: Rect): readonly [number, number] => [x + w / 2, y + h / 2];

/** The text on the back of the folio. */
export const createAbout = (site: Site, works: readonly Work[], onClose: () => void): About => {
  const contacts = contactLinks(site.contact).map((c) =>
    make('p', {}, `${c.label}: `, make('a', { href: c.url }, c.text)));
  const back = button('Back to the paintings');
  back.addEventListener('click', onClose);
  const node = make(
    'article', { class: 'about-back', 'aria-label': `About ${site.name}`, hidden: true, tabindex: '-1' },
    ...aboutText(site, works).map((text) => make('p', {}, text)),
    ...contacts,
    back,
  );

  const heightIn = (frame: Frame): number => {
    const { hidden } = node;
    const { height } = node.style;
    node.hidden = false;
    setStyle(node, 'width', `${backWidth(frame).toFixed(1)}px`);
    setStyle(node, 'height', 'auto');
    const measured = node.offsetHeight + 1;
    setStyle(node, 'height', height);
    node.hidden = hidden;
    return measured;
  };

  const show = (at: Rect, picture: Rect, amount: number, frame: Frame): void => {
    toggle(node, 'hidden', amount <= 0.5);
    if (amount <= 0.5) return;
    setStyle(node, 'left', `${at.x.toFixed(1)}px`);
    setStyle(node, 'top', `${at.y.toFixed(1)}px`);
    setStyle(node, 'width', `${at.w.toFixed(1)}px`);
    setStyle(node, 'height', `${at.h.toFixed(1)}px`);
    // the text lies on the folio while that turns, moves and grows
    const [[x, y], [cx, cy]] = [middleOf(picture), middleOf(at)];
    const angle = (1 - amount) * 180;
    setStyle(node, 'transform', amount >= 1 ? 'none' : [
      `translate(${(x - cx).toFixed(2)}px, ${(y - cy).toFixed(2)}px)`,
      `perspective(${eyeOf(frame)}px)`,
      `rotateY(${angle.toFixed(2)}deg)`,
      `scale(${(picture.w / at.w).toFixed(4)}, ${(picture.h / at.h).toFixed(4)})`,
    ].join(' '));
  };
  return { node, heightIn, show };
};
