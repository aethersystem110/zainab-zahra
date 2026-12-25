import { frontWork, workInFront } from './actions.ts';
import type { AppState } from './state.ts';

/** The part of the plain page with what lies in front on the painted one. */
export const partFor = (state: AppState): HTMLElement | null =>
  document.querySelector<HTMLElement>(state.mode === 'about' ? '#about' : `.works > [data-slug="${workInFront(state).slug}"]`);

/**
 * Whoever enlarges the page so far that the plain one takes over goes on with the same painting, and so does the
 * keyboard. The plain page has just been laid open.
 */
export const goOnInPlain = (state: AppState): void => {
  const { activeElement } = document;
  const part = partFor(state);
  // before anything has been turned, the top of the page with her name is the same place
  if (part && (state.mode !== 'deck' || frontWork(state) > 0)) part.scrollIntoView({ behavior: 'instant', block: 'start' });
  if (activeElement?.closest('#ui')) part?.querySelector('a')?.focus({ preventScroll: true });
};
