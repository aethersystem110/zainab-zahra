/** Writing HTML from data. Every text passes escapeHtml exactly once, on its way into the page. */

const SIGNS: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/**
 * For text and for values in double quotes, which is all this file ever writes. Apostrophes stay as
 * they are, because some chat apps show "&#39;" in link previews.
 */
export const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (sign) => SIGNS[sign] ?? sign);

export type Attributes = Readonly<Record<string, string | number | boolean | null | undefined>>;

const attribute = ([name, value]: readonly [string, Attributes[string]]): string => {
  if (value === null || value === undefined || value === false) return '';
  return value === true ? ` ${name}` : ` ${name}="${escapeHtml(String(value))}"`;
};

/** One element. `inner` has to be safe HTML already; without it there is no end tag, as for img and link. */
export const el = (name: string, attributes: Attributes, inner?: string): string => {
  const start = `<${name}${Object.entries(attributes).map(attribute).join('')}>`;
  return inner === undefined ? start : `${start}${inner}</${name}>`;
};
