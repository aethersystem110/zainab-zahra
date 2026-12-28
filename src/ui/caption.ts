import { asLabel, factsOf, standInSentence, together } from '../../plugins/facts.ts';
import type { Work } from '../core/types.ts';
import { make } from './dom.ts';

export interface Caption {
  readonly node: HTMLElement;
  /**
   * Shows a work, with everything about it once someone has come closer. The new text takes the place of
   * the old one in the direction the paint travels.
   */
  readonly show: (work: Work, href: string, opened: boolean, moving: boolean) => void;
}

const line = (name: string, ...text: readonly string[]): readonly HTMLElement[] =>
  text.length ? [make('p', { class: name }, together(text.join(' ')))] : [];

/** Beside a painting of hers stand labels and no sentences. */
const label = (name: string, ...text: readonly string[]): readonly HTMLElement[] => (text.length ? line(name, asLabel(text)) : []);

const standIn = (work: Work, opened: boolean): readonly HTMLElement[] => {
  const sentence = standInSentence(work, opened);
  if (!sentence) return [];
  const { before, brief, link, url, after } = sentence;
  const museum = make('a', { href: url, target: '_blank', rel: 'noopener' }, link);
  return [make('p', { class: 'stand-in' }, before, make('span', { class: 'brief' }, brief), museum, after)];
};

const textOf = (work: Work, href: string, opened: boolean): HTMLElement => {
  const { what, origin, matter } = factsOf(work);
  // from across the room, where a museum painting is from is enough; of hers, size and material fit in as well
  const facts = opened
    ? [
      // the list with the pictures and their descriptions is out of reach now
      ...line('sr', ...(work.description ? [work.description] : [])),
      ...(work.standIn ? line : label)('origin', ...what, origin),
      ...(work.standIn ? line : label)('closer', ...matter),
      ...line('closer note', ...(work.note ? [work.note] : [])),
    ]
    : work.standIn ? line('origin', origin) : [...label('origin', origin), ...label('hers', ...matter)];
  return make(
    'div', { class: 'caption-text' },
    make('h2', {}, make('a', { href, 'data-open': true }, work.title)),
    ...facts,
    ...standIn(work, opened),
  );
};

/** The old text stays where it was until the new one has gone over it. */
const wipedAway = (text: HTMLElement): HTMLElement => {
  text.className = 'caption-text under';
  text.inert = true;
  text.setAttribute('aria-hidden', 'true');
  text.addEventListener('animationend', () => text.remove());
  return text;
};

export const createCaption = (): Caption => {
  const node = make('div', { class: 'caption' });
  let shown = '';
  let current: HTMLElement | null = null;
  const show = (work: Work, href: string, opened: boolean, moving: boolean): void => {
    const now = `${work.slug} ${opened}`;
    if (now === shown) return;
    shown = now;
    const text = textOf(work, href, opened);
    if (moving) text.classList.add('laid');
    const place = [...(current?.querySelectorAll('a') ?? [])].findIndex((link) => link === document.activeElement);
    node.replaceChildren(...(moving && current ? [wipedAway(current)] : []), text);
    current = text;
    if (place < 0) return;
    // the keyboard goes on to the same link of the new text
    const links = text.querySelectorAll('a');
    (links[place] ?? links[0])?.focus({ preventScroll: true });
  };
  return { node, show };
};
