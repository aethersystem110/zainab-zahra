import { factsOf, standInSentence } from '../../plugins/facts.ts';
import type { Work } from '../core/types.ts';
import { make } from './dom.ts';

export interface Caption {
  readonly node: HTMLElement;
  /**
   * Shows a work, with everything about it once someone has come closer. The new text is laid over
   * the old one in the direction the paint travels.
   */
  readonly show: (work: Work, href: string, opened: boolean, moving: boolean) => void;
}

const line = (name: string, ...text: readonly string[]): readonly HTMLElement[] =>
  text.length ? [make('p', { class: name }, text.join(' '))] : [];

const standIn = (work: Work, opened: boolean): readonly HTMLElement[] => {
  const sentence = standInSentence(work);
  if (!sentence || !work.standIn) return [];
  // the museum's number matters only to someone who has come closer
  const name = opened ? sentence.link : sentence.link.replace(`, ${work.standIn.accession}`, '');
  const link = make('a', { href: sentence.url, target: '_blank', rel: 'noopener' }, name);
  return [make('p', { class: 'stand-in' }, sentence.before, link, sentence.after)];
};

const textOf = (work: Work, href: string, opened: boolean): HTMLElement => {
  const { what, origin, matter } = factsOf(work);
  // from across the room, where it is from is enough; the rest waits until the painting is opened
  const facts = opened
    ? [...line('origin', ...what, origin), ...line('closer', ...matter), ...line('closer note', ...(work.note ? [work.note] : []))]
    : line('origin', origin);
  return make(
    'div', { class: 'caption-text' },
    make('h2', {}, make('a', { href, 'data-open': true }, work.title)),
    ...facts,
    ...standIn(work, opened),
  );
};

export const createCaption = (): Caption => {
  const node = make('div', { class: 'caption' });
  let shown = '';
  const show = (work: Work, href: string, opened: boolean, moving: boolean): void => {
    const now = `${work.slug} ${opened}`;
    if (now === shown) return;
    shown = now;
    const text = textOf(work, href, opened);
    if (moving) text.classList.add('laid');
    node.replaceChildren(text);
  };
  return { node, show };
};
