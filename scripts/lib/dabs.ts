/**
 * The dabs of colour beside an opened painting. Pointing at one keeps its colour, and all others step back into
 * the page. A dab in the colour of the page leaves an empty frame, unless the ground was worked with the brush.
 */
import { KEPT } from '../../src/core/colour.ts';
import { smoothstep } from '../../src/core/math.ts';
import type { Pigment } from '../../src/core/types.ts';
import type { Lab } from './colour.ts';
import { apartness } from './suggest-palette.ts';

/** Distances in OKLab. Closer than this to the page, a pixel cannot be told from it. */
const SEEN = 0.02;
/** From here on a colour is not like the page, and shows wherever it is. */
const UNLIKE = 0.1;
/** With less of a painting than this in sight its frame looks empty. Grounds that were worked show 0.4 and more. */
const ENOUGH = 0.25;

const [LIGHT, GREEN_RED, BLUE_YELLOW] = KEPT.weights;

/** How far a colour steps back while another one is kept: 0 = not at all, 1 = it has become the page. */
const stepsBack = (colour: Lab, only: Lab): number =>
  smoothstep(KEPT.from, KEPT.to, Math.hypot(
    LIGHT * (colour[0] - only[0]), GREEN_RED * (colour[1] - only[1]), BLUE_YELLOW * (colour[2] - only[2]),
  ));

/** Share of the painting that can still be seen while only this colour is kept. */
export const leftOf = (only: Lab, page: Lab, painting: readonly Lab[]): number =>
  painting.filter((colour) => apartness(colour, page) * (1 - stepsBack(colour, only)) > SEEN).length / painting.length;

export const showsSomething = (only: Lab, page: Lab, painting: readonly Lab[]): boolean =>
  apartness(only, page) >= UNLIKE || leftOf(only, page, painting) >= ENOUGH;

/** One sentence for every colour of a work.json that got no dab. */
export const leftOut = (asked: readonly Pigment[] = [], given: readonly Pigment[]): readonly string[] =>
  asked
    .filter(({ hex }) => !given.some((dab) => dab.hex === hex))
    .map(({ name }) => `"${name}" gets no dab: it is the colour of the page, and pointing at it would leave an empty frame. Take it out of "pigments", or choose another "page".`);
