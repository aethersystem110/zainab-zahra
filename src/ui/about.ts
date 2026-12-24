import { contactLinks } from '../../plugins/facts.ts';
import type { Frame } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import { eyeOf } from '../render/shaders/card.ts';
import type { Site } from '../core/types.ts';
import { button, make, setStyle, toggle } from './dom.ts';

export interface About {
  readonly node: HTMLElement;
  readonly show: (at: Rect, amount: number, frame: Frame) => void;
}

/** The text on the back of the folio. */
export const createAbout = (site: Site, onClose: () => void): About => {
  const contacts = contactLinks(site.contact).map((c) =>
    make('p', {}, `${c.label}: `, make('a', { href: c.url }, c.text)));
  const back = button('Back to the paintings');
  back.addEventListener('click', onClose);
  const node = make(
    'article', { class: 'about-back', 'aria-label': `About ${site.name}`, hidden: true, tabindex: '-1' },
    ...site.about.map((text) => make('p', {}, text)),
    ...contacts,
    back,
  );
  const show = (at: Rect, amount: number, frame: Frame): void => {
    toggle(node, 'hidden', amount <= 0.5);
    if (amount <= 0.5) return;
    setStyle(node, 'left', `${at.x.toFixed(1)}px`);
    setStyle(node, 'top', `${at.y.toFixed(1)}px`);
    setStyle(node, 'width', `${at.w.toFixed(1)}px`);
    setStyle(node, 'height', `${at.h.toFixed(1)}px`);
    // the text lies on the folio while that turns
    const angle = (1 - amount) * 180;
    setStyle(node, 'transform', amount >= 1 ? 'none' : `perspective(${eyeOf(frame)}px) rotateY(${angle.toFixed(2)}deg)`);
  };
  return { node, show };
};
