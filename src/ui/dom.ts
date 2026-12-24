type Attributes = Readonly<Record<string, string | boolean | null>>;

/** Makes one element. Text is always set as text, never as markup. */
export const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K, attributes: Attributes = {}, ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== null && value !== false) node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children);
  return node;
};

export const button = (text: string, attributes: Attributes = {}): HTMLButtonElement =>
  make('button', { type: 'button', ...attributes }, text);

const SVG = 'http://www.w3.org/2000/svg';

/** A picture made of one path, for the eye only. */
export const drawing = (viewBox: string, d: string): SVGSVGElement => {
  const picture = document.createElementNS(SVG, 'svg');
  const path = document.createElementNS(SVG, 'path');
  picture.setAttribute('viewBox', viewBox);
  picture.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', d);
  picture.append(path);
  return picture;
};

export const setText = (node: Element, text: string): void => {
  if (node.textContent !== text) node.textContent = text;
};

export const toggle = (node: Element, name: string, on: boolean): void => {
  if (node.hasAttribute(name) !== on) node.toggleAttribute(name, on);
};

export const setStyle = (node: HTMLElement, name: string, value: string): void => {
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
};
