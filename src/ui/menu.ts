import type { Filter } from '../app/state.ts';
import { button, make } from './dom.ts';

export interface Menu {
  readonly node: HTMLElement;
  readonly show: (filter: Filter, about: boolean) => void;
}

const TEXTS: Readonly<Record<Filter, string>> = { all: 'All', miniature: 'Miniatures', abstract: 'Abstracts' };

export const createMenu = (choices: readonly Filter[], aboutHref: string, onFilter: (filter: Filter) => void): Menu => {
  const filters = choices.map((filter) => {
    const node = button(TEXTS[filter], { 'aria-pressed': 'false' });
    node.addEventListener('click', () => onFilter(filter));
    return { filter, node };
  });
  const about = make('a', { href: aboutHref, 'data-about': true }, 'About');
  const group = make('div', { role: 'group', 'aria-label': 'Which paintings' }, ...filters.map((f) => f.node));
  const node = make('nav', { class: 'menu', 'aria-label': 'Site' }, ...(filters.length > 0 ? [group] : []), about);
  const show = (filter: Filter, isAbout: boolean): void => {
    for (const f of filters) f.node.setAttribute('aria-pressed', String(!isAbout && f.filter === filter));
    if (isAbout) about.setAttribute('aria-current', 'page');
    else about.removeAttribute('aria-current');
  };
  return { node, show };
};
