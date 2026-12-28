import type { Rgb } from '../core/colour.ts';
import type { FolioDraw } from '../core/compose.ts';
import type { Frame } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import type { Script } from '../core/types.ts';
import type { Trail } from './trail.ts';

export interface Ink {
  readonly page: Rgb;
  /** The same page while its paint is wet. */
  readonly paint: Rgb;
  readonly name: Rgb;
  readonly ink: Rgb;
}

/** One page: a colour, and her name on it, filled with a painting. */
export interface PageDraw extends Ink {
  readonly work: number;
  readonly script: Script;
  /** What her name stands around: the painting with its ruled lines, or the text about her. */
  readonly front: Rect;
  /** 0 = her name is large, at the deck. 1 = it is small, in the corner. */
  readonly corner: number;
  /** How much of the painting shows inside the letters. */
  readonly filled: number;
}

export interface FolioPaint extends Ink {
  readonly pose: FolioDraw;
  readonly aspect: number;
  /** 0 = a few broad dabs, 5 = the painting itself. */
  readonly detail: number;
  /** Unit of the ruled line, in CSS pixels. */
  readonly line: number;
  /** How much of the light falls on the empty margin: 0 for a folio at rest in front. */
  readonly loose: number;
  /** How much of the full scan is mixed in. */
  readonly scan: number;
  /** One colour to keep while the others step back into the page. */
  readonly only: { readonly lab: Rgb; readonly amount: number } | null;
}

/** Everything that is on the screen in one frame. */
export interface SceneDraw {
  readonly frame: Frame;
  /** Seconds, the clock of the pointer's strokes. */
  readonly now: number;
  readonly from: PageDraw;
  /** The page whose paint is landing, or that the pointer uncovers. */
  readonly to: PageDraw | null;
  readonly f: number;
  /** How much of her name is written: 0 = nothing, 1 = the letters have their full weight. */
  readonly written: number;
  /** The strokes fly outwards from here. */
  readonly source: Rect;
  readonly trail: Trail | null;
  /** The opening: the first painting as a window full of dabs, before the page is brushed over it. */
  readonly field: { readonly work: number; readonly grow: number } | null;
  readonly lens: { readonly u: number; readonly v: number; readonly amount: number };
  /** While the deck races its folios take the colour of the page, so that nothing flashes. */
  readonly air: { readonly colour: Rgb; readonly amount: number };
  readonly folios: readonly FolioPaint[];
}
