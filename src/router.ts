import { close, frontWork, goToWork, openFront, showAbout, workInFront } from './app/actions.ts';
import type { Machine } from './app/machine.ts';
import type { AppState } from './app/state.ts';
import { parseRoute, pathOf, type Route } from './core/routes.ts';
import type { Site } from './core/types.ts';

const routeOf = (state: AppState): Route =>
  state.mode === 'work' ? { view: 'work', slug: workInFront(state).slug } : { view: state.mode };

const titleOf = (state: AppState, site: Site): string => {
  if (state.mode === 'about') return `About ${site.name}`;
  if (state.mode === 'deck') return `${site.name} ${site.nameUrdu}`;
  const work = workInFront(state);
  return work.standIn ? `${work.title}, a stand-in on ${site.name}'s site` : `${work.title} by ${site.name}`;
};

const apply = (state: AppState, route: Route): AppState => {
  if (route.view === 'deck') return close(state);
  if (route.view === 'about') return showAbout(state);
  const index = state.works.findIndex((w) => w.slug === route.slug);
  if (index < 0 || (state.mode === 'work' && frontWork(state) === index)) return state;
  return openFront(goToWork(state, index));
};

export interface Router {
  /** Writes the address after the state has changed. */
  readonly follow: (state: AppState) => void;
}

/** Keeps the address and the page in step, so that every painting can be linked, and Back works. */
export const createRouter = (machine: Machine, site: Site, base: string): Router => {
  let path = pathOf(routeOf(machine.state()), base);

  addEventListener('popstate', () => {
    const route = parseRoute(location.pathname, base) ?? { view: 'deck' as const };
    path = pathOf(route, base);
    machine.send((state) => apply(state, route));
    document.title = titleOf(machine.state(), site);
  });

  const follow = (state: AppState): void => {
    const next = pathOf(routeOf(state), base);
    if (next === path) return;
    const opened = history.state as { readonly fromDeck?: boolean } | null;
    path = next;
    document.title = titleOf(state, site);
    if (state.mode === 'deck' && opened?.fromDeck) return history.back();
    const turning = state.mode === 'work' && location.pathname.includes('/work/');
    if (turning) history.replaceState(opened, '', next);
    else if (state.mode === 'deck') history.replaceState(null, '', next);
    else history.pushState({ fromDeck: location.pathname === base || opened?.fromDeck }, '', next);
  };
  return { follow };
};
