import { clamp, type Rect } from './math.ts';

/** Album folios are one size, whatever picture is mounted on them: width / height. */
export const FOLIO = 0.76;
/** How much of the folio the picture may fill. */
export const MOUNT = { w: 0.9, h: 0.92 } as const;
/**
 * The share of the folio above the picture. The wide margin lies at the foot,
 * so the strips of the folios behind show pictures and not only paper.
 */
const HEAD = 0.019;
/** Height / width of the upright sheets she works on most, 8.5 by 6.5 inches. The folio is made for them. */
const USUAL = 8.5 / 6.5;
/** The ruled lines reach this many of their units beyond the picture. */
export const RULED = 7;
/** So many units of the ruled lines are as wide as a folio. */
export const UNITS = 480;
/** Folios fade out behind this depth. */
export const DEPTH = 5.7;
/** Width of the menu at the bottom right with its margins, in CSS pixels, at the usual size of text. */
const MENU = 296;

/** What the camera, the round corners and the bar at the bottom of a phone take from its window, in CSS pixels. */
export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export interface Frame {
  readonly vw: number;
  readonly vh: number;
  /** Paintings may lie there, words may not. */
  readonly safe: Insets;
  /** How much larger than usual someone reads: 1, or what they have set in their browser. */
  readonly text: number;
  /** Upright and square windows: the text stands below the deck, and not beside it. */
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

type Sized = Pick<Frame, 'vw' | 'vh' | 'safe' | 'text'>;

/** Free space at the edges of the window, --edge in app.css. */
export const edgeOf = (vw: number): number => clamp(vw * 0.025, 18, 44);

/** How much there is to read about a painting, in characters. */
export interface Lengths {
  readonly title: number;
  /** The paragraphs below it: what it is and where it is from, then how large it is and what it is made of. */
  readonly facts: readonly number[];
  /** What she says about it, which stands a little apart. 0 when she says nothing. */
  readonly note: number;
  /** Whose it is. 0 when it is hers. */
  readonly whose: number;
  /** The same in a low window, where there is room for nothing else but the title. */
  readonly brief: number;
}

/** What the layout has to know about a painting. */
export interface Piece {
  /** Height / width. */
  readonly aspect: number;
  readonly lengths: Lengths;
}

/** The longest words an opened painting usually has, a museum's included: they decide whether a window is large enough. */
export const LONGEST: Lengths = { title: 49, facts: [145, 60], note: 0, whose: 59, brief: 73 };
/** The words at the deck, where all paintings share one place: a title, and size and material in one line. */
const AT_DECK = { title: 30, matter: 48 } as const;
/** Longer words do not get more room, or nothing would be left to the painting. The build tells her so. */
export const MOST = { title: 80, note: 240 } as const;

/** The width of an average letter of the text and of a title, in type sizes. */
const [LETTER, CAPITAL] = [0.46, 0.47] as const;

/** How many lines texts of so many characters take in a column. All sizes in pixels. */
const linesIn = (width: number, letter: number, lengths: readonly number[]): number =>
  lengths.reduce((sum, length) => sum + Math.ceil((length * letter) / width), 0);

/** Size of the text in a stacked window, the same as in app.css. */
const typeOf = ({ vw, text }: Sized): number => clamp(8.8 + 0.0145 * vw, 14, 20) * text;

/** The height of a title of so many characters in a stacked window, in type sizes. */
const titleLines = (width: number, em: number, length: number): number =>
  1.56 * linesIn(width, 1.5 * CAPITAL * em, [length]);

/** What the title, the line below it and the menu need at the bottom of a stacked window. */
const footOf = (size: Sized): number => {
  const { vw, safe } = size;
  const em = typeOf(size);
  const width = vw - 2 * edgeOf(vw);
  const lines = titleLines(width, em, AT_DECK.title) + 1.38 * linesIn(width, LETTER * em, [AT_DECK.matter]);
  return Math.max(128, 7.4 * em, (3.43 + lines) * em) + safe.bottom;
};

/** The same below an opened painting: dabs, everything there is to read about it, the buttons. */
const openedFootOf = (frame: Frame, { title, facts, note, whose, brief }: Lengths): number => {
  const { vw, low, safe, text } = frame;
  const em = typeOf(frame);
  const width = vw - 2 * edgeOf(vw);
  const told = low ? [brief] : [...facts, Math.min(note, MOST.note), whose];
  const apart = note > 0 && !low ? 1.2 : 0;
  const lines = titleLines(width, em, Math.min(title, MOST.title)) + 1.38 * linesIn(width, LETTER * em, told) + apart;
  return 54 * text + em * (3.5 + lines) + safe.bottom;
};

/** From here down a stacked window belongs to the words: those of the deck, or of an opened painting. */
export const wordsFrom = (frame: Frame, opened?: Lengths): number =>
  frame.vh - (opened ? openedFootOf(frame, opened) : footOf(frame));

/** The middle of the words at the bottom left, or in a stacked window of all words at the bottom. */
export const placeOfWords = (frame: Frame, opened?: Lengths): Pick<Rect, 'x' | 'y'> => {
  const { vw, vh, stacked, safe } = frame;
  return stacked ? { x: vw / 2, y: (wordsFrom(frame, opened) + vh) / 2 } : { x: safe.left + edgeOf(vw) + 110, y: vh - 60 };
};

/** Her name is small: so wide in a window of this width, in either script. */
const usualName = ({ vw, text }: Sized): number => clamp(120 + 0.062 * vw, 118, 250) * Math.min(text, 1.25);
/** The Urdu is the higher of the two: this share of the width. */
const NAME_HEIGHT = 0.28;
/** Between her name and whatever lies beside it: a little more than the ruled lines of an opened painting. */
const CLEAR = 14;
/** What the button that closes a painting takes from the first line of a stacked window. */
const CLOSE = 78;

/** In a stacked window she shares the first line only with that button. */
const nameStacked = (size: Sized): number => {
  const { vw, safe, text } = size;
  return Math.min(usualName(size), vw - 2 * edgeOf(vw) - safe.left - safe.right - CLOSE * text);
};

/** The middle of the first line, below what a camera covers. The button is so high, and her name a little higher. */
const middleOfLine = (button: number, name: number): number => Math.max(button, (NAME_HEIGHT * name) / 2 + 8);

/** What the first line of a stacked window takes: her name on the right, and on the left the button that closes a painting. */
export const headOf = (size: Sized): number => {
  const name = nameStacked(size);
  return size.safe.top + middleOfLine(27.7 * size.text, name) + (NAME_HEIGHT * name) / 2 + 10 + 0.008 * size.vw;
};

/**
 * How a stacked window shares out the height between her name and the words: the strips of the folios behind, and at least
 * so much air above and below. The rest belongs to the painting.
 */
const STACK = { strips: 0.072, air: 0.02 } as const;
/** The largest picture with its ruled lines ends at this share of a folio in a stacked window. */
const FILLED = HEAD + MOUNT.h + (RULED * FOLIO) / UNITS;

interface Stack {
  readonly folioY: number;
  readonly h: number;
  readonly strips: number;
}

const stackOf = (size: Sized): Stack => {
  const top = headOf(size);
  const free = size.vh - footOf(size) - top;
  const strips = STACK.strips * free;
  const h = Math.min((free * (1 - 2 * STACK.air) - strips) / FILLED, size.vw / FOLIO);
  // a window that is narrow for its height leaves a rest, which goes around the pile
  return { folioY: top + strips + (free - strips - h * FILLED) / 2, h, strips };
};

/** The share of a step count that the visible strips of the rear folios add up to. */
const STRIPS = 5 * (1 - 5 / 12.4);

/** Beside the deck of a narrower window the words would have short lines. */
const NARROW = 1.06;
/** The share of a wide window's height that a folio takes. */
const TALL = 0.872;
/** They need a column of so many pixels. A small window that is hardly wider than high has none. */
const COLUMN = 120;

export const frameOf = (vw: number, vh: number, safe: Insets = NO_INSETS, text = 1): Frame => {
  const free = vh - safe.top - safe.bottom;
  const stacked = vw <= vh * NARROW || (vw - TALL * free * FOLIO) / 2 < COLUMN;
  const low = vh <= 560;
  const unit = clamp(Math.min(vw, vh * 1.3) / 1100, 0.55, 1.35);
  if (stacked) {
    const { h, folioY, strips } = stackOf({ vw, vh, safe, text });
    const w = h * FOLIO;
    const folio: Rect = { x: (vw - w) / 2, y: folioY, w, h };
    return { vw, vh, safe, text, stacked, low, folio, head: HEAD, step: strips / STRIPS, unit };
  }
  // the painting takes the window: only thin strips of the pile above it, and a hand's breadth of page below
  const h = TALL * free;
  const w = h * FOLIO;
  const folio: Rect = { x: (vw - w) / 2, y: safe.top + 0.117 * free, w, h };
  return { vw, vh, safe, text, stacked, low, folio, head: HEAD, step: 0.0315 * free, unit };
};

/** How much wider than the front folio a turned one can be beside the menu. Below 0 it has to leave the window. */
const roomBelow = ({ vw, folio, safe, text }: Frame): number => (vw - 2 * (MENU * text + safe.right)) / folio.w - 1;

/** True where a turned folio is out of sight afterwards. In other windows it lies at the lower edge. */
export const leavesWindow = (frame: Frame): boolean => frame.stacked || roomBelow(frame) < 0;

/** How far a folio or painting goes aside to be out of sight. */
export const wayOut = ({ x, w }: Rect): number => 1.04 * (x + w);

/**
 * Where a folio lies. depth 0 is the front, 1, 2, 3 lie behind it,
 * -1 has been turned and only shows at the bottom edge of the window.
 */
export const folioAt = (depth: number, frame: Frame, spread = 1): Rect => {
  const { folio, step, vh } = frame;
  // a turned folio lies nearer and looks larger, but it stays clear of the menu, or leaves the window
  const gone = leavesWindow(frame);
  const nearer = gone ? 0.3 : Math.min(roomBelow(frame), 0.2);
  const scale = depth >= 0 ? 1 - 0.092 * depth : 1 - nearer * depth;
  const away = -Math.min(depth, 0);
  const y =
    depth >= 0
      ? folio.y - step * spread * depth * (1 - depth / 12.4)
      : folio.y + away * (vh - folio.y + (gone ? 0.02 : -0.028) * vh) * (0.86 + 0.14 * away);
  const w = folio.w * scale;
  return { x: folio.x + (folio.w - w) / 2, y, w, h: folio.h * scale };
};

/** How far a folio behind can come up before it touches her name or the edge of the window. */
export const headroomOf = (depth: number, frame: Frame): number =>
  Math.max(0, folioAt(depth, frame).y - (frame.stacked ? headOf(frame) : 0) - 4);

export const fadeAt = (depth: number): number => clamp((DEPTH - depth) / 0.7, 0, 1);

/** The picture, true to its proportions, mounted high on its folio. aspect = height / width. */
export const pictureOn = (folio: Rect, aspect: number, head: number = HEAD): Rect => {
  const w = Math.min(folio.w * MOUNT.w, (folio.h * MOUNT.h) / aspect);
  return { x: folio.x + (folio.w - w) / 2, y: folio.y + folio.h * head, w, h: w * aspect };
};

/** A lying painting may take this share of the window: beside it lie the words, and on a phone only the edge. */
const WIDEST = { wide: 0.6, stacked: 0.9 } as const;

/**
 * How much wider than the others the sheet of this painting is in front. One that lies gets as much of the window
 * as one that stands: two paintings of one size, one turned, are the same size here as well.
 */
export const widthOf = ({ folio, vw, stacked }: Frame, aspect: number): number => {
  const most = ((stacked ? WIDEST.stacked : WIDEST.wide) * vw) / (folio.w * MOUNT.w);
  return clamp(Math.sqrt(USUAL / aspect), 1, Math.max(1, Math.min(USUAL, most)));
};

/** A sheet with another width around the same middle. */
export const widened = (r: Rect, k: number): Rect => (k === 1 ? r : { ...r, x: r.x - (r.w * (k - 1)) / 2, w: r.w * k });

/** Where the picture in front lies when nothing moves. A low one hangs in the middle of the place a usual one takes. */
export const mountedAt = (frame: Frame, aspect: number): Rect => {
  const picture = pictureOn(widened(frame.folio, widthOf(frame, aspect)), aspect, frame.head);
  return { ...picture, y: picture.y + lowerBy(frame, picture.h) };
};

/** How much lower than at the head of its folio a picture of this height hangs in front. */
export const lowerBy = ({ folio }: Frame, h: number): number => Math.max(0, folio.w * MOUNT.w * USUAL - h) / 2;

/** Unit of the ruled lines around a picture on its folio, in CSS pixels. */
export const lineOf = ({ folio }: Pick<Frame, 'folio'>): number => folio.w / UNITS;

/** A picture together with its ruled lines. */
export const framed = ({ x, y, w, h }: Rect, line: number): Rect => {
  const by = RULED * line;
  return { x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by };
};

/** The painting in front with its ruled lines, as it lies there when nothing moves. */
export const paintingAt = (frame: Frame, aspect: number): Rect =>
  framed(mountedAt(frame, aspect), lineOf(frame));

/** How far an opened painting with its ruled lines stays away from the edges of the window. */
const RIM = 8;

/** What an opened picture leaves free: on the left for the text, on the right for her name, the colours and the buttons. */
export const roomsOf = ({ vw, stacked, low, safe, text }: Frame): { readonly left: number; readonly right: number } => {
  if (stacked) return { left: RIM + safe.left, right: RIM + safe.right };
  // the lower the window, the wider the lines have to be
  if (low) return { left: Math.min(vw * 0.44, 340 * text) + safe.left * 0.6, right: Math.max(150 * text, Math.min(vw * 0.16, 260)) + safe.right };
  const side = Math.min(clamp(vw * 0.225, 250 * text, 520 * text), vw * 0.3);
  return { left: side + safe.left, right: side + safe.right };
};

/** One unit of the ruled lines around a picture, as a share of its width. */
const lineShare = (aspect: number, frame: Frame): number => lineOf(frame) / mountedAt(frame, aspect).w;

/** True when an enlarged picture has grown into the place of the text. */
export const crowdsText = (picture: Rect, lengths: Lengths, frame: Frame): boolean => {
  if (frame.stacked) return picture.y + picture.h > wordsFrom(frame, lengths) + 4 || picture.y < 8 + frame.safe.top;
  const { left, right } = roomsOf(frame);
  return picture.x < left * 0.93 || frame.vw - picture.x - picture.w < right * 0.93;
};

/** The opened picture before anyone zooms: as large as the window allows beside its text. */
export const openedPicture = ({ aspect, lengths }: Piece, frame: Frame): Rect => {
  const { vw, vh, stacked, safe } = frame;
  const { left, right } = roomsOf(frame);
  // her name above it and the text below it keep their places, and beside the text the scale does
  const margin = Math.max(vh * 0.07, Math.min(56, vh * 0.085));
  const top = stacked ? headOf(frame) : margin + safe.top;
  const maxH = (stacked ? wordsFrom(frame, lengths) - 14 : vh - Math.max(margin, safe.bottom + 8)) - top;
  // in a stacked window the ruled lines need a place of their own beside the painting
  const lines = stacked ? 2 * RULED * lineShare(aspect, frame) : 0;
  const w = Math.min((vw - left - right) / (1 + lines), maxH / (aspect + lines));
  const h = w * aspect;
  return { x: Math.max((vw - w) / 2, left), y: top + (maxH - h) / 2, w, h };
};

/** An opened painting with its ruled lines, which have grown with it. */
export const openedPainting = (piece: Piece, frame: Frame): Rect => {
  const opened = openedPicture(piece, frame);
  return framed(opened, lineShare(piece.aspect, frame) * opened.w);
};

/** Of the folios behind the front one, the widest reaches so far from the middle of the window, as a share of a folio. */
const PILE = (1 - 0.092) / 2;

/**
 * How wide her name is. It is as large in every view as in all the others, so there has to be room for it beside the
 * pile and beside every opened painting.
 */
export const nameWidth = (frame: Frame): number => {
  const { vw, stacked, safe, folio } = frame;
  if (stacked) return nameStacked(frame);
  const free = Math.min(roomsOf(frame).right, vw / 2 - PILE * folio.w);
  return Math.min(usualName(frame), free - safe.right - edgeOf(vw) - CLEAR);
};

/** The middle of the first line of a window, from its upper edge. app.css hangs the button there as well. */
export const topLineOf = (frame: Frame): number => {
  const { vw, stacked, low, safe, text } = frame;
  const button = stacked ? 27.7 * text : 0.6 * edgeOf(vw) + (low ? 20 : 21.3) * text;
  return safe.top + middleOfLine(button, nameWidth(frame));
};

/** The middle of the button at the upper left. */
export const placeOfClose = (frame: Frame): Pick<Rect, 'x' | 'y'> =>
  ({ x: frame.safe.left + edgeOf(frame.vw) + 20, y: topLineOf(frame) });

/** The dabs at the right side of a wide window: one of them, the space to the next, and how far above the middle they hang. */
const DABS = { usual: [44, 5.6, 0], low: [32, 0, 9.6] } as const;
/** Two rows of buttons in the usual size of text, and how much of the margin below them they use. */
const BUTTONS = { usual: 75.8, low: 70.2, below: 7.2 } as const;

/**
 * Where so many dabs begin, see .palette in app.css. Null in a window so low that they would touch her name above them or
 * the buttons below.
 */
export const topOfDabs = (frame: Frame, count: number): number | null => {
  const { vw, vh, low, safe, text } = frame;
  const size = low ? 'low' : 'usual';
  const [dab, gap, up] = DABS[size];
  const high = (count * (dab + gap) - gap) * text;
  const top = vh / 2 - up * text - high / 2;
  const name = topLineOf(frame) + (NAME_HEIGHT * nameWidth(frame)) / 2;
  const buttons = vh - safe.bottom - 0.8 * edgeOf(vw) - (BUTTONS[size] - BUTTONS.below) * text;
  return top >= name + 4 && top + high <= buttons ? top : null;
};

/** What her name takes from the right side of a window. */
const besideName = (frame: Frame): number => nameWidth(frame) + edgeOf(frame.vw) + frame.safe.right + CLEAR;

/** Room for the menu at the lower edge of a stacked window. */
const FOOT = 64;

/** How wide the text about her is: as wide as a folio, as long as that leaves enough letters in a line. */
export const backWidth = ({ vw, stacked, folio, safe }: Frame): number =>
  stacked ? Math.min(vw - 32 - safe.left - safe.right, 620) : clamp(folio.w, 330, 620);

/**
 * Where the text about her stands: the back of the folio, as high as the text or as the window allows. high: the height
 * the text takes at `backWidth`.
 */
export const aboutAt = (frame: Frame, high: number): Rect => {
  const { vw, vh, stacked, safe, text } = frame;
  const w = backWidth(frame);
  // in a small window it goes to the left of the menu, or lies above it, to the left of her name
  const beside = vw - w - Math.max(MENU * text + safe.right, besideName(frame));
  const above = !stacked && beside < 12 + safe.left;
  const x = above ? safe.left + (vw - safe.left - besideName(frame) - w) / 2 : Math.min((vw - w) / 2, stacked ? Infinity : beside);
  const top = stacked ? headOf(frame) : (above ? 12 : 0.06 * vh) + safe.top;
  const floor = vh - safe.bottom - (stacked ? FOOT * text : above ? 48 * text : 0.06 * vh);
  const h = Math.min(high, floor - top);
  return { x, y: top + (floor - top - h) / 2, w, h };
};

/** Where the text beside the deck ends: before the folio that comes next, if one can see it already. */
export const deckRoom = (frame: Frame): number => {
  const next = folioAt(-1, frame);
  return next.y < frame.vh - 4 ? Math.min(next.x, frame.folio.x) : frame.folio.x;
};

/** Size of a title in a wide window, the same as in app.css. */
const titleOf = ({ vw, low, text }: Frame): number => (low ? 21.6 : clamp(16.8 + vw * 0.0095, 24, 37.6)) * text;

/** The width of the menu in a stacked window, in type sizes. */
const ROW = 16.2;

/**
 * False where the words, as large as someone reads them, do not fit or leave next to nothing to the paintings.
 * Then the plain page, which scrolls, is the better one.
 */
export const hasRoom = (frame: Frame): boolean => {
  const { vw, vh, stacked, low, safe, text } = frame;
  if (openedPicture({ aspect: 1.25, lengths: LONGEST }, frame).h < 0.3 * Math.min(vh, 1.8 * vw)) return false;
  if (stacked) return vw - 2 * edgeOf(vw) >= ROW * typeOf(frame);
  const width = roomsOf(frame).left - edgeOf(vw) - safe.left - 14;
  const [title, em] = [titleOf(frame), (low ? 14 : 16) * text];
  const facts = linesIn(width, LETTER * em, [...LONGEST.facts, LONGEST.whose]);
  const words = 1.04 * title * linesIn(width, CAPITAL * title, [LONGEST.title]) + 1.38 * em * facts;
  // the button that closes the painting stands above them
  return words <= 0.78 * vh;
};
