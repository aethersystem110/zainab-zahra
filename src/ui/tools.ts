import type { Work } from '../core/types.ts';
import { button, make, setText } from './dom.ts';

export interface ToolEvents {
  readonly onStep: (folios: number) => void;
  readonly onLifeSize: () => void;
  readonly onShare: () => Promise<string>;
}

export interface Tools {
  readonly node: HTMLElement;
  readonly show: (work: Work, lifeSize: boolean) => void;
  readonly focusLifeSize: () => void;
}

const MESSAGE_MS = 2600;

/** What one can do with an opened painting. */
export const createTools = (events: ToolEvents): Tools => {
  const previous = button('Previous', { class: 'previous' });
  const next = button('Next');
  const life = button('Life size', { 'aria-pressed': 'false' });
  const share = button('Share', { class: 'share' });
  let timer = 0;
  previous.addEventListener('click', () => events.onStep(-1));
  next.addEventListener('click', () => events.onStep(1));
  life.addEventListener('click', events.onLifeSize);
  share.addEventListener('click', async () => {
    setText(share, await events.onShare());
    window.clearTimeout(timer);
    timer = window.setTimeout(() => setText(share, 'Share'), MESSAGE_MS);
  });
  const node = make('div', { class: 'tools' }, share, life, previous, next);
  const show = (work: Work, lifeSize: boolean): void => {
    life.hidden = !work.size;
    life.setAttribute('aria-pressed', String(lifeSize));
  };
  return { node, show, focusLifeSize: () => life.focus({ preventScroll: true }) };
};
