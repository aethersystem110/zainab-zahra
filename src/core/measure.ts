import { edgeOf, type Frame } from './layout.ts';
import { clamp, type Rect } from './math.ts';

/** A bank card, ISO/IEC 7810 ID-1, in millimetres. */
export const BANK_CARD = { w: 85.6, h: 53.98 } as const;

/** CSS pixels for one millimetre on typical screens of each kind. */
const TYPICAL = { phone: 6.05, tablet: 5.2, desk: 4.25 } as const;

/** What to believe before anyone has measured. A phone stays a phone when it lies on its side. */
export const guessPixelsPerMm = (coarsePointer: boolean, vw: number, vh: number): number =>
  TYPICAL[!coarsePointer ? 'desk' : Math.min(vw, vh) < 500 ? 'phone' : 'tablet'];

export const validCalibration = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number.parseFloat(value) : Number.NaN;
  return Number.isFinite(n) && n >= 1.5 && n <= 20 ? n : null;
};

const LENGTHS_MM = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500] as const;

export interface ScaleBar {
  readonly mm: number;
  readonly px: number;
  readonly label: string;
}

const lengthLabel = (mm: number): string => (mm >= 10 ? `${mm / 10} cm` : `${mm} mm`);

/** The longest round length that still fits the bar. */
export const scaleBar = (pixelsPerMm: number, longest = 150): ScaleBar => {
  const mm = [...LENGTHS_MM].reverse().find((l) => l * pixelsPerMm <= longest) ?? LENGTHS_MM[0];
  return { mm, px: mm * pixelsPerMm, label: lengthLabel(mm) };
};

/** Free space between the frame of the picture and the card. */
const GAP = 24;
/** The button above and those below keep their places. */
const [ABOVE, BELOW] = [56, 112] as const;
/** Height of the piece of a card that is enough to compare its short side. */
const STRIP = 92;

/** How far the ruled lines reach beyond a picture of this size: 7 of 360 parts of its folio, see layout.ts. */
const rulesAround = (w: number, h: number): number => Math.max(w * 0.0227, h * 0.0168);

/** Between these heights the card is out of the way of all buttons. */
const clearOf = ({ vh, safe }: Frame): readonly [number, number] => [ABOVE + safe.top, vh - BELOW - safe.bottom];

/** Where a picture of this size has to begin so that it and a card beside it lie in the middle. Null where both do not fit. */
const besideCard = (w: number, h: number, pixelsPerMm: number, frame: Frame): number | null => {
  const { vw, safe } = frame;
  const rules = rulesAround(w, h);
  const all = rules + w + rules + GAP + BANK_CARD.w * pixelsPerMm;
  const [top, floor] = clearOf(frame);
  const fits = all <= vw * 0.96 - safe.left - safe.right && BANK_CARD.h * pixelsPerMm <= floor - top;
  return fits ? (vw + safe.left - safe.right - all) / 2 + rules : null;
};

/** The picture at its real size, a little left of the middle where a bank card fits beside it. */
export const lifeSizeRect = (
  size: { readonly width: number; readonly height: number },
  pixelsPerMm: number,
  frame: Frame,
): Rect => {
  const [w, h] = [size.width * pixelsPerMm, size.height * pixelsPerMm];
  return { x: besideCard(w, h, pixelsPerMm, frame) ?? (frame.vw - w) / 2, y: (frame.vh - h) / 2, w, h };
};

export interface CardOutline {
  readonly rect: Rect;
  /** How wide this side of a real card is. */
  readonly mm: number;
  /** True when only the short side of the card is drawn. */
  readonly short: boolean;
}

/** Only the short side of the card, above the picture or at the bottom of the window, away from the buttons. */
const shortSide = (room: number, h: number, frame: Frame): CardOutline => {
  const { vw, vh, stacked, safe } = frame;
  const [top] = clearOf(frame);
  const [x, floor] = stacked ? [(vw - h) / 2, 60] : [edgeOf(vw) + safe.left, 26];
  const y = room >= STRIP ? top + room - STRIP : vh - STRIP - floor - safe.bottom;
  return { rect: { x: room >= STRIP ? (vw - h) / 2 : x, y, w: h, h: STRIP }, mm: BANK_CARD.h, short: true };
};

/**
 * The outline of a bank card, beside the picture or above it. Where neither fits, its short side is
 * enough to compare. That is always so on a phone, which is narrower than a card is long.
 */
export const bankCardOutline = (picture: Rect, pixelsPerMm: number, frame: Frame): CardOutline => {
  const { vw } = frame;
  const [w, h] = [BANK_CARD.w * pixelsPerMm, BANK_CARD.h * pixelsPerMm];
  const away = rulesAround(picture.w, picture.h) + GAP;
  const [top, floor] = clearOf(frame);
  if (besideCard(picture.w, picture.h, pixelsPerMm, frame) !== null) {
    const y = clamp(picture.y + picture.h - h, top, floor - h);
    return { rect: { x: picture.x + picture.w + away, y, w, h }, mm: BANK_CARD.w, short: false };
  }
  const room = picture.y - away - top;
  if (h > room || w + 32 > vw) return shortSide(room, h, frame);
  return { rect: { x: (vw - w) / 2, y: top + room - h, w, h }, mm: BANK_CARD.w, short: false };
};
