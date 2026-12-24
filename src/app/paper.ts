import { setLive } from './live.ts';
import { workInFront } from './actions.ts';
import type { AppState } from './state.ts';

/** The part of the plain page that is on the screen. Null for the deck, where all of them are. */
const openedPart = (state: AppState): HTMLElement | null => {
  if (state.mode === 'about') return document.querySelector<HTMLElement>('#about');
  if (state.mode === 'deck') return null;
  return document.querySelector<HTMLElement>(`.works > [data-slug="${workInFront(state).slug}"]`);
};

const showOnly = (chosen: HTMLElement | null): void => {
  for (const part of document.querySelectorAll<HTMLElement>('.site, .works > .work, #about')) {
    part.hidden = chosen !== null && part !== chosen;
  }
  // the small line with her name belongs to the page of a work, and is laid out for the first one on it
  const site = document.querySelector<HTMLElement>('.site');
  const { route, slug } = document.body.dataset;
  if (site && route === 'work' && chosen && chosen.dataset['slug'] === slug) site.hidden = false;
};

/**
 * Paper gets the plain page, with one painting on a sheet, instead of a squeezed picture of the window. Of an opened
 * painting, or of the text about her, only that sheet is printed.
 */
export const listenToPrinter = (stateNow: () => AppState | null, back: () => void): void => {
  let focused: Element | null = null;
  addEventListener('beforeprint', () => {
    const state = stateNow();
    focused = document.activeElement;
    showOnly(state && openedPart(state));
    setLive(false);
  });
  addEventListener('afterprint', () => {
    showOnly(null);
    back();
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
  });
};
