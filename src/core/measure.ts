import { clamp, type Rect } from './math.ts';

/** A bank card, ISO/IEC 7810 ID-1, in millimetres. */
export const BANK_CARD = { w: 85.6, h: 53.98 } as const;

/** CSS pixels for one millimetre before anyone has measured: a guess from typical screens. */
export const guessPixelsPerMm = (coarsePointer: boolean, vw: number): number =>
  coarsePointer && vw < 900 ? 6.05 : 4.25;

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

/** The picture at its real size, a little left of the middle where a bank card fits beside it. */
export const lifeSizeRect = (
  size: { readonly width: number; readonly height: number },
  pixelsPerMm: number,
  vw: number,
  vh: number,
): Rect => {
  const w = size.width * pixelsPerMm;
  const h = size.height * pixelsPerMm;
  const rules = rulesAround(w, h);
  const all = rules + w + rules + GAP + BANK_CARD.w * pixelsPerMm;
  const x = all <= vw * 0.96 ? (vw - all) / 2 + rules : (vw - w) / 2;
  return { x, y: (vh - h) / 2, w, h };
};

/** Free space between the frame of the picture and the card. */
const GAP = 24;
/** Below the outline the buttons keep their place. */
const FOOT = 112;
/** Height of the piece of a card that is enough to compare its short side. */
const STRIP = 92;

/** How far the ruled lines reach beyond a picture of this size: 7 of 360 parts of its folio, see layout.ts. */
const rulesAround = (w: number, h: number): number => Math.max(w * 0.0227, h * 0.0168);

export interface CardOutline {
  readonly rect: Rect;
  /** How wide this side of a real card is. */
  readonly mm: number;
  /** True when only the short side of the card is drawn. */
  readonly short: boolean;
}

/**
 * The outline of a bank card beside the picture. Where there is no room it lies on the picture, and
 * on a phone, which is narrower than a card is long, only the short side of the card is used.
 */
export const bankCardOutline = (picture: Rect, pixelsPerMm: number, vw: number, vh: number): CardOutline => {
  const [w, h] = [BANK_CARD.w * pixelsPerMm, BANK_CARD.h * pixelsPerMm];
  if (w + 32 > vw) {
    return { rect: { x: (vw - h) / 2, y: vh - STRIP - 60, w: h, h: STRIP }, mm: BANK_CARD.h, short: true };
  }
  const right = picture.x + picture.w + rulesAround(picture.w, picture.h) + GAP;
  const x = right + w <= vw - 12 ? right : (vw - w) / 2;
  const y = clamp(picture.y + picture.h - h, 12, Math.max(12, vh - h - FOOT));
  return { rect: { x, y, w, h }, mm: BANK_CARD.w, short: false };
};
