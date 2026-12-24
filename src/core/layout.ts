import { clamp, type Rect } from './math.ts';
import type { Script } from './types.ts';

/** Album folios are one size, whatever picture is mounted on them: width / height. */
export const FOLIO = 0.76;
/** How much of the folio the picture may fill. */
export const MOUNT = { w: 0.86, h: 0.88 } as const;
/** Folios fade out behind this depth. */
export const DEPTH = 5.7;
/** Width of the menu at the bottom right with its margins, in CSS pixels. */
const MENU = 296;

export interface Frame {
  readonly vw: number;
  readonly vh: number;
  /** Upright and square windows: her name stands above and below the deck, the text at the bottom. */
  readonly stacked: boolean;
  /** Low windows, such as a phone on its side: there is only room for what matters most. */
  readonly low: boolean;
  /** The front folio at rest. */
  readonly folio: Rect;
  /** Distance between the top edges of the first two folios. */
  readonly step: number;
  /** Scale for strokes and lines: 1 on a laptop. */
  readonly unit: number;
}

/** Free space at the edges of the window, --edge in app.css. */
const edgeOf = (vw: number): number => clamp(vw * 0.025, 18, 44);

/** Size of the text in a stacked window, the same as in app.css. */
const typeOf = (vw: number): number => clamp(8.8 + 0.0145 * vw, 14, 20);
/** What the title, the line below it and the menu need at the bottom of a stacked window. */
const footOf = (vw: number): number => Math.max(128, 7.4 * typeOf(vw));

/** Characters in the longest facts of a work: what it is and where it is from, how large it is, whose it is. */
const FACTS = [145, 60, 55] as const;
/** The same with an opened painting: dabs, title, the facts and the buttons. A low window shows only the last fact. */
const openedFootOf = ({ vw, low }: { readonly vw: number; readonly low: boolean }): number => {
  const em = typeOf(vw);
  const inLine = (vw - 2 * edgeOf(vw)) / (0.46 * em);
  const lines = FACTS.slice(low ? 2 : 0).reduce((sum, length) => sum + Math.ceil(length / inLine), 0);
  // without the long facts there is nothing to spare for a title in two lines
  return 54 + em * (5.3 + 1.38 * lines + (low ? 1.56 : 0));
};

/** How a stacked window shares out the height above its foot: word, strips, folio, word. */
const STACK = { word: 0.148, strips: 0.106, folio: 0.575, lower: 0.128, gap: 0.0215 } as const;

/** From top to bottom: a word, the strips of the folios behind, the front folio, a word, the text. */
const stackOf = (vw: number, vh: number) => {
  const top = 10 + 0.012 * vh;
  const free = vh - footOf(vw) - top;
  const h = Math.min(STACK.folio * free, (vw * 0.84) / FOLIO);
  // a window that is narrow for its height leaves a rest, which goes around the folio
  const rest = STACK.folio * free - h;
  const word: Rect = { x: 0.06 * vw, y: top, w: 0.88 * vw, h: STACK.word * free + rest * 0.3 };
  const folioY = word.y + word.h + (STACK.gap + STACK.strips) * free + rest * 0.2;
  const lowerY = folioY + h + STACK.gap * free * 0.4;
  const lower: Rect = { x: 0.06 * vw, y: lowerY, w: 0.88 * vw, h: STACK.lower * free + rest * 0.3 };
  return { word, folioY, h, lower, strips: STACK.strips * free };
};

/** The share of a step count that the visible strips of the rear folios add up to. */
const STRIPS = 5 * (1 - 5 / 12.4);

/** Beside the deck of a narrower window her name would be small. */
const NARROW = 1.06;

export const frameOf = (vw: number, vh: number): Frame => {
  const stacked = vw <= vh * NARROW;
  const low = vh <= 560;
  const unit = clamp(Math.min(vw, vh * 1.3) / 1100, 0.55, 1.35);
  if (stacked) {
    const { h, folioY, strips } = stackOf(vw, vh);
    const w = h * FOLIO;
    return { vw, vh, stacked, low, folio: { x: (vw - w) / 2, y: folioY, w, h }, step: strips / STRIPS, unit };
  }
  const h = 0.62 * vh;
  const w = h * FOLIO;
  const folio: Rect = { x: (vw - w) / 2, y: 0.585 * vh - h / 2, w, h };
  return { vw, vh, stacked, low, folio, step: 0.076 * vh, unit };
};

/**
 * Where a folio lies. depth 0 is the front, 1, 2, 3 lie behind it,
 * -1 has been turned and only shows at the bottom edge of the window.
 */
export const folioAt = (depth: number, frame: Frame, spread = 1): Rect => {
  const { folio, step, vw, vh, stacked } = frame;
  // a turned folio lies nearer and looks larger, but it stays clear of the menu, or leaves the window
  const room = (vw - 2 * MENU) / folio.w - 1;
  const gone = stacked || room < 0;
  const nearer = gone ? 0.34 : Math.min(room, 0.34);
  const scale = depth >= 0 ? 1 - 0.092 * depth : 1 - nearer * depth;
  const away = -Math.min(depth, 0);
  const y =
    depth >= 0
      ? folio.y - step * spread * depth * (1 - depth / 12.4)
      : folio.y + away * (vh - folio.y + (gone ? 0.02 : -0.058) * vh) * (0.86 + 0.14 * away);
  const w = folio.w * scale;
  return { x: folio.x + (folio.w - w) / 2, y, w, h: folio.h * scale };
};

export const fadeAt = (depth: number): number => clamp((DEPTH - depth) / 0.7, 0, 1);

/** The picture, true to its proportions, in the middle of its folio. aspect = height / width. */
export const pictureOn = (folio: Rect, aspect: number): Rect => {
  const w = Math.min(folio.w * MOUNT.w, (folio.h * MOUNT.h) / aspect);
  const h = w * aspect;
  return { x: folio.x + (folio.w - w) / 2, y: folio.y + (folio.h - h) / 2, w, h };
};

/** What an opened picture leaves free: on the left for the text, on the right for the colours and buttons. */
export const roomsOf = ({ vw, stacked, low }: Frame): { readonly left: number; readonly right: number } => {
  if (stacked) return { left: 16, right: 16 };
  // the lower the window, the wider the lines have to be
  if (low) return { left: Math.min(vw * 0.44, 340), right: 150 };
  const side = Math.min(clamp(vw * 0.225, 250, 520), vw * 0.3);
  return { left: side, right: side };
};

/** True when an enlarged picture has grown into the place of the text. */
export const crowdsText = (picture: Rect, frame: Frame): boolean => {
  if (frame.stacked) return picture.y + picture.h > frame.vh - openedFootOf(frame) + 4 || picture.y < 8;
  const { left, right } = roomsOf(frame);
  return picture.x < left * 0.93 || frame.vw - picture.x - picture.w < right * 0.93;
};

/** The opened picture before anyone zooms: as large as the window allows beside its text. */
export const openedPicture = (aspect: number, frame: Frame): Rect => {
  const { vw, vh, stacked } = frame;
  const { left, right } = roomsOf(frame);
  // the button above it and the text below it keep their places, and beside the text the scale does
  const margin = stacked ? 56 : Math.max(vh * 0.07, Math.min(56, vh * 0.085));
  const maxH = vh - margin - (stacked ? openedFootOf(frame) + 14 : margin);
  const w = Math.min(vw - left - right, maxH / aspect);
  const h = w * aspect;
  return { x: Math.max((vw - w) / 2, left), y: margin + (maxH - h) / 2, w, h };
};

/** The back of the folio, where the text about her stands. */
export const backOfFolio = (frame: Frame): Rect => {
  const { vw, vh, stacked, folio } = frame;
  if (stacked) {
    const w = Math.min(vw - 32, 620);
    const y = stackOf(vw, vh).word.h + 0.035 * vh + 14;
    return { x: (vw - w) / 2, y, w, h: vh - y - 64 };
  }
  // a little wider than the folio, up to where her name begins
  const w = clamp(folio.w + (vw - folio.w) * 0.016, 330, 620);
  const h = Math.min(vh * 0.88, 860);
  // in a small window it makes room for the menu, on its right or, where that is too narrow, below
  const beside = vw - w - MENU;
  if (beside < 12) return { x: 12, y: 12, w, h: vh - 60 };
  return { x: Math.min((vw - w) / 2, beside), y: (vh - h) / 2, w, h };
};

/** In a small window the text about her needs the place where her name stands. */
export const aboutCoversName = (frame: Frame): boolean =>
  !frame.stacked && backOfFolio(frame).x < frame.folio.x * 0.965;

export interface WordShape {
  readonly cell: readonly [number, number];
  /** Extent of the written word as a share of its cell. */
  readonly width: number;
  readonly height: number;
  readonly ascent: number;
  readonly descent: number;
  /** Type size as a share of the cell's width. */
  readonly em: number;
}
export type WordId = 'zainab' | 'zahra' | 'zainabUrdu' | 'zahraUrdu';
export interface WordSheet {
  readonly cell: { readonly w: number; readonly h: number; readonly spread: number };
  readonly words: Readonly<Record<WordId, WordShape>>;
}

export interface PlacedWord {
  readonly cell: readonly [number, number];
  /** The word's whole cell on the screen. */
  readonly rect: Rect;
}

/** Urdu runs from right to left, so Zainab stands on the right of the painting. */
export const wordsOf = (script: Script): readonly [WordId, WordId] =>
  script === 'latin' ? ['zainab', 'zahra'] : ['zahraUrdu', 'zainabUrdu'];

/** Size of the written word at a type size of 1. */
const extent = (s: WordShape, sheet: WordSheet): { w: number; h: number } => ({
  w: s.width / s.em,
  h: (s.height * sheet.cell.h) / sheet.cell.w / s.em,
});

const placed = (s: WordShape, sheet: WordSheet, cx: number, cy: number, em: number): PlacedWord => {
  const w = em / s.em;
  const h = (w * sheet.cell.h) / sheet.cell.w;
  return { cell: s.cell, rect: { x: cx - w / 2, y: cy - h / 2, w, h } };
};

/** Where the text beside the deck ends: before the folio that comes next, if one can see it already. */
export const deckRoom = (frame: Frame): number => {
  const next = folioAt(-1, frame);
  return next.y < frame.vh - 4 ? Math.min(next.x, frame.folio.x) : frame.folio.x;
};

/** What the title and the words under it need at the bottom of a wide window, see app.css. */
export const captionRoom = (frame: Frame): number => {
  const { vw, low } = frame;
  const below = edgeOf(vw) * 0.8 + 12;
  if (low) return below + 106;
  const width = Math.min(deckRoom(frame) - edgeOf(vw) - 14, 512);
  const title = clamp(16.8 + vw * 0.0095, 24, 37.6);
  // widths of the longest title, place and museum, measured in the fonts of the page
  const inTitle = clamp(Math.ceil((20 * title) / width), 1, 3);
  const inText = Math.ceil(290 / width) + Math.ceil(345 / width);
  return below + title * (1.04 * inTitle + 0.32) + 22.1 * inText;
};

const beside = (sheet: WordSheet, script: Script, frame: Frame): readonly [PlacedWord, PlacedWord] => {
  const { vw, vh, folio } = frame;
  const [l, r] = wordsOf(script).map((id) => sheet.words[id]) as [WordShape, WordShape];
  const gap = (vw - folio.w) / 2;
  const urdu = script === 'urdu';
  const tallest = Math.max(extent(l, sheet).h, extent(r, sheet).h);
  const widest = Math.max(extent(l, sheet).w, extent(r, sheet).w);
  const floor = vh - captionRoom(frame);
  const em = Math.min(
    (gap * (urdu ? 0.93 : 0.9)) / widest,
    Math.min(vh * (urdu ? 0.62 : 0.4), floor - 0.03 * vh) / tallest,
  );
  const middle = folio.y + folio.h / 2 - (urdu ? 0.03 : 0.02) * vh;
  // Latin words share a baseline; Urdu words are balanced around the same height.
  const y = (s: WordShape): number => (urdu ? middle : middle + (l.ascent - s.ascent + s.descent) * em * 0.5);
  // in a low window they move up, out of the way of the title
  const lowest = Math.max(...[l, r].map((s) => y(s) + (extent(s, sheet).h * em) / 2));
  const up = Math.max(0, lowest - floor);
  return [
    placed(l, sheet, gap / 2 + (urdu ? gap * 0.02 : 0), y(l) - up, em),
    placed(r, sheet, vw - gap / 2, y(r) - up, em),
  ];
};

const aboveAndBelow = (sheet: WordSheet, script: Script, frame: Frame): readonly [PlacedWord, PlacedWord] => {
  const { word, lower } = stackOf(frame.vw, frame.vh);
  const [first, second] = script === 'urdu' ? (['zainabUrdu', 'zahraUrdu'] as const) : (['zainab', 'zahra'] as const);
  const fit = (s: WordShape, room: Rect): number =>
    Math.min(room.w / extent(s, sheet).w, room.h / extent(s, sheet).h);
  const [a, b] = [sheet.words[first], sheet.words[second]];
  // Latin words share one size. The Urdu ones are drawn as large as each place allows.
  const emA = fit(a, word);
  const emB = script === 'latin' ? Math.min(emA, fit(b, lower)) : fit(b, lower);
  return [
    placed(a, sheet, frame.vw / 2, word.y + word.h / 2, emA),
    placed(b, sheet, frame.vw / 2, lower.y + lower.h / 2, emB),
  ];
};

/** Her name, one word on each side of the folio, or one above and one below it. */
export const placeWords = (
  sheet: WordSheet,
  script: Script,
  frame: Frame,
): readonly [PlacedWord, PlacedWord] =>
  frame.stacked ? aboveAndBelow(sheet, script, frame) : beside(sheet, script, frame);

/** Which half of letters.webp fills the first and the second placed word: 0 = left, 1 = right. */
export const halvesFor = (script: Script, frame: Frame): readonly [number, number] =>
  frame.stacked && script === 'urdu' ? [1, 0] : [0, 1];

