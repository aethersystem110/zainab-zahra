import { clamp, type Rect } from './math.ts';

/** Album folios are one size, whatever picture is mounted on them: width / height. */
export const FOLIO = 0.76;
/** How much of the folio the picture may fill. */
export const MOUNT = { w: 0.88, h: 0.9 } as const;
/**
 * The share of the folio above the picture. The wide margin lies at the foot,
 * so the strips of the folios behind show pictures and not only paper.
 */
const HEAD = { wide: 0.035, stacked: 0.02 } as const;
/** The ruled lines reach this many of their units beyond the picture. */
export const RULED = 7;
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
  /** The share of a folio's height above its picture. */
  readonly head: number;
  /** Distance between the top edges of the first two folios. */
  readonly step: number;
  /** Scale for strokes and lines: 1 on a laptop. */
  readonly unit: number;
}

/** Free space at the edges of the window, --edge in app.css. */
export const edgeOf = (vw: number): number => clamp(vw * 0.025, 18, 44);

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

/**
 * How a stacked window shares out the height above its foot: word, strips, folio, word.
 * The second word stands on the empty foot of the folio, so together they are a little more than the whole.
 */
const STACK = { word: 0.148, strips: 0.106, folio: 0.615, lower: 0.128, gap: 0.0215 } as const;
/** The largest picture with its ruled lines ends at this share of a folio in a stacked window. */
const FILLED = HEAD.stacked + MOUNT.h + (RULED * FOLIO) / 360;

export interface Stack {
  /** The places of the two words. The second one begins right under the painting. */
  readonly word: Rect;
  readonly lower: Rect;
  readonly folioY: number;
  readonly h: number;
  readonly strips: number;
  readonly gap: number;
}

/** From top to bottom: a word, the strips of the folios behind, the front folio, a word, the text. */
export const stackOf = (vw: number, vh: number): Stack => {
  const top = 10 + 0.012 * vh;
  const free = vh - footOf(vw) - top;
  const h = Math.min(STACK.folio * free, (vw * 0.84) / FOLIO);
  // a window that is narrow for its height leaves a rest, which goes around the folio
  const rest = (STACK.folio * free - h) * FILLED;
  const gap = STACK.gap * free;
  const word: Rect = { x: 0.06 * vw, y: top, w: 0.88 * vw, h: STACK.word * free + rest * 0.3 };
  const folioY = word.y + word.h + gap + STACK.strips * free + rest * 0.2;
  const lower: Rect = { x: 0.06 * vw, y: folioY + h * FILLED + gap, w: 0.88 * vw, h: STACK.lower * free + rest * 0.3 };
  return { word, folioY, h, lower, strips: STACK.strips * free, gap };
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
    const folio: Rect = { x: (vw - w) / 2, y: folioY, w, h };
    return { vw, vh, stacked, low, folio, head: HEAD.stacked, step: strips / STRIPS, unit };
  }
  const h = 0.62 * vh;
  const w = h * FOLIO;
  const folio: Rect = { x: (vw - w) / 2, y: 0.595 * vh - h / 2, w, h };
  return { vw, vh, stacked, low, folio, head: HEAD.wide, step: 0.085 * vh, unit };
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

/** How far a folio behind can come up before it touches the word above the pile or the edge of the window. */
export const headroomOf = (depth: number, frame: Frame): number => {
  const { vw, vh, stacked } = frame;
  const word = stacked ? stackOf(vw, vh).word : null;
  return Math.max(0, folioAt(depth, frame).y - (word ? word.y + word.h : 0) - 4);
};

export const fadeAt = (depth: number): number => clamp((DEPTH - depth) / 0.7, 0, 1);

/** The picture, true to its proportions, mounted high on its folio. aspect = height / width. */
export const pictureOn = (folio: Rect, aspect: number, head: number = HEAD.wide): Rect => {
  const w = Math.min(folio.w * MOUNT.w, (folio.h * MOUNT.h) / aspect);
  return { x: folio.x + (folio.w - w) / 2, y: folio.y + folio.h * head, w, h: w * aspect };
};

/** Unit of the ruled lines around a picture on its folio, in CSS pixels. */
export const lineOf = ({ folio }: Pick<Frame, 'folio'>): number => folio.w / 360;

/** A picture together with its ruled lines. */
export const framed = ({ x, y, w, h }: Rect, line: number): Rect => {
  const by = RULED * line;
  return { x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by };
};

/** The painting in front with its ruled lines, as it lies there when nothing moves. */
export const paintingAt = (frame: Frame, aspect: number): Rect =>
  framed(pictureOn(frame.folio, aspect, frame.head), lineOf(frame));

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

/** An opened painting with its ruled lines, which have grown with it. */
export const openedPainting = (aspect: number, frame: Frame): Rect => {
  const opened = openedPicture(aspect, frame);
  return framed(opened, (lineOf(frame) * opened.w) / pictureOn(frame.folio, aspect, frame.head).w);
};

/** Room for her name in the corner of a stacked window and, at the lower edge, for the menu. */
const [CORNER, FOOT] = [62, 64] as const;

/** How wide the text about her is: as wide as a folio, as long as that leaves enough letters in a line. */
export const backWidth = ({ vw, stacked, folio }: Frame): number =>
  stacked ? Math.min(vw - 32, 620) : clamp(folio.w, 330, 620);

/** Where the text about her stands. */
export interface AboutPlace {
  /** The back of the folio, as high as the text or as the window allows. */
  readonly back: Rect;
  /** What her name stands around. */
  readonly front: Rect;
  /** True where the text leaves no room for her large name, which then goes to the corner. */
  readonly crowded: boolean;
}

/** The text fills the space between the menu and her name, which stands in the corner or above and below it. */
const aboutStacked = (frame: Frame, text: number): AboutPlace => {
  const { vw, vh } = frame;
  const { word, lower, gap } = stackOf(vw, vh);
  const [from, to] = [word.y + word.h + gap, vh - FOOT - lower.h - gap];
  const crowded = text > to - from;
  const [top, room] = crowded ? [CORNER, vh - CORNER - FOOT] : [from, to - from];
  const w = backWidth(frame);
  const h = Math.min(text, room);
  const back: Rect = { x: (vw - w) / 2, y: top + (room - h) / 2, w, h };
  return { back, front: { ...back, y: top, h: room }, crowded };
};

/** The most her small name takes in the corner of a wide window. */
export const cornerWidth = (vw: number): number => clamp(vw * 0.15, 120, 260);

/** text: the height it takes at `backWidth`. */
export const aboutAt = (frame: Frame, text: number): AboutPlace => {
  const { vw, vh, stacked, folio } = frame;
  if (stacked) return aboutStacked(frame, text);
  const w = backWidth(frame);
  // in a small window it makes room for the menu: on its right or, where her name then has no corner, below
  const beside = vw - w - MENU;
  const under = beside < edgeOf(vw) + cornerWidth(vw) + 12;
  const [top, bottom] = under ? [12, 48] : [0.06 * vh, 0.06 * vh];
  const h = Math.min(text, vh - top - bottom);
  const x = under ? vw - w - 12 : Math.min((vw - w) / 2, beside);
  const back: Rect = { x, y: top + (vh - top - bottom - h) / 2, w, h };
  return { back, front: back, crowded: Math.min(x, vw - x - w) < folio.x * 0.9 };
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
