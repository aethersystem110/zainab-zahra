import type { CardOutline } from '../core/measure.ts';
import { make, setStyle, setText, toggle } from './dom.ts';

export interface BankCard {
  readonly node: HTMLElement;
  readonly show: (outline: CardOutline | null, amount: number) => void;
}

const KEY_STEP = 0.02;

/**
 * An outline as large as a bank card. Whoever holds a real one against the screen can drag the
 * corner until both match; from then on the painting has its true size.
 */
export const createBankCard = (onPixelsPerMm: (pixelsPerMm: number) => void): BankCard => {
  const corner = make('button', { type: 'button', class: 'corner', 'aria-label': 'Drag until the outline is as large as a real bank card. Arrow keys work too.' });
  const text = make('p');
  const node = make('div', { class: 'bank-card', hidden: true }, text, corner);
  let left = 0;
  let top = 0;
  let width = 0;
  let mm = 1;
  /** Where the corner was taken, as a distance from the outline's edge. */
  let taken: number | null = null;
  const apply = (w: number): void => onPixelsPerMm(Math.min(20, Math.max(1.5, w / mm)));
  corner.addEventListener('pointerdown', (e) => {
    corner.setPointerCapture(e.pointerId);
    taken = e.clientX - left - width;
  });
  corner.addEventListener('pointermove', (e) => {
    if (taken !== null) apply(e.clientX - left - taken);
  });
  corner.addEventListener('lostpointercapture', () => {
    taken = null;
    apply(width);
  });
  corner.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    apply(width * (1 + by * KEY_STEP));
  });
  const show = (outline: CardOutline | null, amount: number): void => {
    toggle(node, 'hidden', !outline || amount < 0.02);
    if (!outline) return;
    const at = outline.rect;
    // the outline stays where it is while its corner is being pulled
    if (taken === null) [left, top] = [at.x, at.y];
    width = at.w;
    mm = outline.mm;
    setStyle(node, 'transform', `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`);
    setStyle(node, 'width', `${at.w.toFixed(1)}px`);
    setStyle(node, 'height', `${at.h.toFixed(1)}px`);
    setStyle(node, 'opacity', String(Math.round(amount * 100) / 100));
    toggle(node, 'data-short', outline.short);
    setText(text, `Hold ${outline.short ? 'the short side of a' : 'a'} bank card here. If it does not fit, drag the corner.`);
  };
  return { node, show };
};
