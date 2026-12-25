import { isLive } from '../app/live.ts';
import type { Work } from '../core/types.ts';
import { toggle } from './dom.ts';

export interface List {
  /** Follows the deck: the link of the front painting is the one that Tab reaches, and only the chosen ones are listed. */
  readonly show: (front: number, chosen: readonly number[]) => void;
  /** The link of the painting in front. */
  readonly link: () => HTMLElement | null;
}

/**
 * The list of paintings that every page is served with. The painted version covers it, but keyboards
 * and screen readers go on using it. Its focus is drawn around the painting in front.
 */
export const createList = (root: ParentNode, works: readonly Work[], onReach: (work: number) => void): List => {
  const items = works.map((work) => root.querySelector<HTMLElement>(`[data-slug='${work.slug}']`));
  const linkOf = (work: number): HTMLElement | null => items[work]?.querySelector('a.picture') ?? null;
  let front = -1;
  for (const item of items) for (const link of item?.querySelectorAll('a') ?? []) link.tabIndex = -1;

  const mark = (e: Event): void => {
    const inside = e.type === 'focusin' && items.findIndex((item) => item?.contains(e.target as Node));
    toggle(document.documentElement, 'data-in-list', inside !== false && inside >= 0);
    if (inside !== false && inside >= 0) onReach(inside);
  };
  for (const item of items) {
    item?.addEventListener('focusin', mark);
    item?.addEventListener('focusout', mark);
  }

  const show = (work: number, chosen: readonly number[]): void => {
    items.forEach((item, i) => item && toggle(item, 'data-aside', i !== work && !chosen.includes(i)));
    // behind the plain page the deck goes on, but there the links are left alone
    if (work === front || !isLive()) return;
    const [before, now] = [linkOf(front), linkOf(work)];
    if (before) before.tabIndex = -1;
    if (now) now.tabIndex = 0;
    front = work;
    if (before && before === document.activeElement) now?.focus({ preventScroll: true });
  };
  return { show, link: () => linkOf(front) };
};
