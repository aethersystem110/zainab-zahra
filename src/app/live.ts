const root = document.documentElement;

/** True while the painted page lies over the plain one. */
export const isLive = (): boolean => root.classList.contains('live');

/** The painted page wakes one link of the list at a time, the one in front. On the plain page Tab reaches them all. */
const wakeList = (all: boolean): void => {
  for (const link of document.querySelectorAll<HTMLElement>(all ? '.works a[tabindex="-1"]' : '.works a[data-asleep]')) {
    link.toggleAttribute('data-asleep', all);
    link.tabIndex = all ? 0 : -1;
  }
};

/** Lays the painted page over the plain one, or takes it away. */
export const setLive = (on: boolean, listAsleep = false): void => {
  root.classList.toggle('live', on);
  const list = document.querySelector<HTMLElement>('#main');
  if (list) list.inert = on && listAsleep;
  // her name in the served page lies under the painted one, where a keyboard's focus would not be seen
  for (const link of document.querySelectorAll<HTMLElement>('.site a')) link.tabIndex = on ? -1 : 0;
  wakeList(!on);
};
