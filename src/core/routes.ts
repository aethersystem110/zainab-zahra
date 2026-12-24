export type Route =
  | { readonly view: 'deck' }
  | { readonly view: 'work'; readonly slug: string }
  | { readonly view: 'about' };

/** Reads an address below the base path. Unknown addresses give null. */
export const parseRoute = (path: string, base: string): Route | null => {
  if (!`${path}/`.startsWith(base)) return null;
  const parts = path
    .slice(base.length)
    .replace(/(^|\/)index\.html$/, '$1')
    .split('/')
    .filter(Boolean);
  if (parts.length === 0) return { view: 'deck' };
  if (parts.length === 1 && parts[0] === 'about') return { view: 'about' };
  if (parts.length === 2 && parts[0] === 'work') return { view: 'work', slug: parts[1]! };
  return null;
};

export const pathOf = (route: Route, base: string): string => {
  if (route.view === 'work') return `${base}work/${route.slug}/`;
  return route.view === 'about' ? `${base}about/` : base;
};
