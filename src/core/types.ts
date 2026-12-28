/** Shapes shared by the build scripts and the browser code. */

export type Kind = 'miniature' | 'abstract';
export type Script = 'latin' | 'urdu';
/** Left, top, right, bottom as fractions 0..1 of the image file. */
export type Box = readonly [number, number, number, number];
export type Point = readonly [number, number];

export interface Colours {
  /** The whole page, and the margin of the folio: a quiet colour of the painting, as a thin wash on wasli. */
  readonly page: string;
  /** The same colour as it comes out of the painting: stronger, and wet. It dries to `page`. */
  readonly paint: string;
  /** Her name where the painting inside it is too close to the page, and the ruled line. */
  readonly name: string;
  /** Text and thin lines. At least 4.5:1 on `page`. */
  readonly ink: string;
}

export interface Pigment {
  /** A plain colour word, never a claim about the pigment that was used. */
  readonly name: string;
  readonly hex: string;
}

export interface StandIn {
  /** As the museum puts it: "Attributed to Bishandas". */
  readonly painter?: string;
  readonly museum: string;
  readonly accession: string;
  readonly url: string;
  readonly licence: 'CC0';
}

/** Which spots fill her name, as fractions of painting.jpg, and how much they are enlarged. */
export interface LetterSpots {
  readonly zoom: number;
  readonly left: Point;
  readonly right: Point;
}

/** As a person writes them: `paint` can be left to the build. */
export type ColoursFile = Omit<Colours, 'paint'> & Partial<Pick<Colours, 'paint'>>;

/** content/works/<slug>/work.json, as a person writes it. */
export interface WorkFile {
  readonly title: string;
  /** Title of the whole painting when only a part of it is shown. */
  readonly detailOf?: string;
  /** Left out where nobody has said which of the two it is. */
  readonly kind?: Kind;
  readonly date: string;
  readonly place?: string;
  readonly medium?: string;
  /** The size in her own words, such as 8.5” x 6.5”. It is shown instead of the millimetres. */
  readonly dimensions?: string;
  /** Millimetres of what the shown picture covers on the real sheet. */
  readonly size?: { readonly width: number; readonly height: number };
  /** One or two sentences by the artist. */
  readonly note?: string;
  /** What can be seen, for people who cannot see it. */
  readonly description?: string;
  /** Present while a museum painting stands in for one of hers. */
  readonly standIn?: StandIn;
  /** Part of painting.jpg to show. Default: all of it. */
  readonly crop?: Box;
  /** The build chooses these three from the painting when they are missing. */
  readonly colours?: ColoursFile;
  readonly letters?: LetterSpots;
  readonly pigments?: readonly Pigment[];
}

/** One word's window into letters.webp. */
export interface LetterWindow {
  /** Where the word's centre falls inside this half, 0..1. */
  readonly u: number;
  readonly v: number;
  /** Size of this half in units of the shown painting's width. */
  readonly w: number;
  readonly h: number;
}

export interface WorkFiles {
  /** Longest side 1500. */
  readonly card: string;
  /** The same picture with a longest side of 1100, for screens that cannot show more. */
  readonly small: string;
  /** Two halves stacked: left word on top, right word below. */
  readonly letters: string;
  /** Up to 3400 on the longest side, loaded only on hover or when opened. */
  readonly full: string;
  /** 1200 x 630 picture for shared links. */
  readonly og: string;
}

/** src/generated/manifest.json: what the build hands to the browser. */
export interface Work extends Omit<WorkFile, 'crop' | 'colours' | 'letters' | 'pigments'> {
  readonly slug: string;
  readonly colours: Colours;
  readonly pigments: readonly Pigment[];
  /** Height divided by width of the shown picture. */
  readonly aspect: number;
  readonly files: WorkFiles;
  readonly cardPixels: readonly [number, number];
  readonly smallPixels: readonly [number, number];
  readonly fullPixels: readonly [number, number];
  readonly letters: {
    readonly zoom: number;
    readonly left: LetterWindow;
    readonly right: LetterWindow;
  };
  /** SEED_W x SEED_H average colours, row by row from the top left, as base64 RGB bytes. */
  readonly seed: string;
}

export const SEED_W = 12;
export const SEED_H = 16;

/** content/site.json */
export interface Site {
  /** Public address, ends with a slash. Its path is the base path of the site. */
  readonly url: string;
  readonly name: string;
  readonly nameUrdu: string;
  readonly description: string;
  /** false keeps search engines away while museum paintings stand in. */
  readonly listed: boolean;
  readonly contact: { readonly email: string | null; readonly instagram: string | null };
  /** Paragraphs on the back of the folio. */
  readonly about: readonly string[];
  /** Slugs in deck order. The first one opens the site. */
  readonly order: readonly string[];
}

export interface Manifest {
  readonly works: readonly Work[];
}
