/** Pictures in memory, and the one way to take a part of one at another size. */
import sharp from 'sharp';
import type { Sharp } from 'sharp';
import type { Rect, Size } from './windows.ts';

/** Red, green and blue bytes, row by row. */
export interface Pixels extends Size {
  readonly data: Uint8Array;
}

// sharp keeps recent pictures in memory; at a hundred megabytes for a decoded painting that adds up.
sharp.cache(false);

/** Turned upright, in sRGB, without transparency. */
export async function decode(file: string): Promise<Pixels> {
  const { data, info } = await sharp(file)
    .autoOrient()
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 3) throw new Error(`Expected red, green and blue, got ${info.channels} channels.`);
  return { data, width: info.width, height: info.height };
}

export const encode = ({ data, width, height }: Pixels): Sharp => sharp(data, { raw: { width, height, channels: 3 } });

/** A part of a picture, resized exactly. */
export const cut = (picture: Pixels, part: Rect, size: Size): Sharp =>
  encode(picture).extract(part).resize(size.width, size.height, { fit: 'fill' });

export async function cutPixels(picture: Pixels, part: Rect, size: Size): Promise<Pixels> {
  return { data: await cut(picture, part, size).raw().toBuffer(), ...size };
}
