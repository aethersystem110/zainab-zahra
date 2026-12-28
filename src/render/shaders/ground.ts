import { FLOOD } from '../../core/ground.ts';
import { COMMON, DABS, FULLSCREEN, ON_PAPER } from './common.ts';

export const GROUND_VS = FULLSCREEN;

/**
 * The page and her name. Two pages can be visible at once: the one that leaves (0) and the one
 * whose paint is landing (1). Its paint comes out of the painting strong and wet, and dries to the quiet colour of the
 * page behind its own front. The letters are windows onto an enlarged part of the painting.
 */
export const GROUND_FS = `${COMMON}${ON_PAPER}
in vec2 v;
out vec4 o;
uniform vec2 uRes;
uniform vec4 uFrom;                        // the painting the paint is thrown from: left, top, right, bottom
uniform float uUnit, uF, uIntro, uDpr, uWritten;
uniform vec2 uSheet;                       // cell width of the word sheet, spread, both in its pixels
uniform sampler2D uWords, uMask, uField;
struct Page {
  vec3 page, paint, name, ink;
  vec4 word[2];                            // left, top, width, height of the word's cell
  vec2 cell[2];
  vec4 spot[2];                            // centre u v inside the half, half (0 or 1), half the written word in px
  vec4 span;                               // half width, half height, enlarged painting width in px, how much of it shows
  vec4 lens;                               // u, v, aspect, amount
  float line;                              // unit of the outline in px
};
uniform Page uPage[2];
uniform sampler2D uLetters0, uLetters1, uLens0;
float edgeOf(vec2 px, vec4 r, vec2 cell) {
  vec2 uv = (px - r.xy) / r.zw;
  if (any(lessThan(uv, vec2(.002))) || any(greaterThan(uv, vec2(.998)))) return -99.;
  // letters that are still being written begin in the middle of their heaviest strokes
  float edge = .50196 + .5 * (1. - uWritten);
  return (textureLod(uWords, (cell + uv) * .5, 0.).r - edge) * 2.008 * uSheet.y * (r.z / uSheet.x);
}
vec3 letters(int i, vec2 uv, float across) {
  float texels = float(i == 0 ? textureSize(uLetters0, 0).x : textureSize(uLetters1, 0).x);
  float lod = max(0., log2(texels / (across * uDpr)) - .4);
  return i == 0 ? textureLod(uLetters0, uv, lod).rgb : textureLod(uLetters1, uv, lod).rgb;
}
vec3 filling(int i, int side, vec2 px) {
  Page p = uPage[i];
  vec2 off = (px - p.word[side].xy - p.word[side].zw * .5) / p.span.z;
  vec2 uv = p.spot[side].xy + off / p.span.xy;
  uv = clamp(1. - abs(1. - mod(uv, 2.)), .004, .996);
  vec3 c = mix(p.name, letters(i, vec2(uv.x, (uv.y + p.spot[side].z) * .5), p.span.x * p.span.z), p.span.w);
  c = mix(c, p.ink, .2);                   // thin letters need a drop of ink in their colour to be read
  if (i == 0 && p.lens.w > 0.) {
    // the spot under the pointer lies between the words, so the second goes on where the first one ends
    vec2 at = p.lens.xy + (off + vec2(p.spot[side].w / p.span.z, 0.)) * vec2(1., 1. / p.lens.z);
    float lod = max(0., log2(float(textureSize(uLens0, 0).x) / (p.span.z * uDpr)) - .4);
    c = mix(c, textureLod(uLens0, 1. - abs(1. - mod(at, 2.)), lod).rgb, p.lens.w);
  }
  return c;
}
// how wet the paint is at a place, a while after the strokes have gone over it. Before that it is fresh
float wetness(vec2 px) {
  float beyond = length(max(max(uFrom.xy - px, px - uFrom.zw), 0.));
  float born = clamp(beyond / (length(uRes) * ${FLOOD.reach}), 0., 1.) * ${FLOOD.spread};
  born += (noise(px / (120. * uUnit)) - .5) * .16;
  return (1. - smoothstep(born + .1, born + .42, uF)) * (1. - smoothstep(.7, .99, uF));
}
vec3 scene(int i, vec2 px, float wet) {
  Page p = uPage[i];
  vec4 rough = texture(uRough, v);
  vec3 page = onPaper(mix(p.page, p.paint, wet), rough);
  float a = edgeOf(px, p.word[0], p.cell[0]), b = edgeOf(px, p.word[1], p.cell[1]);
  int side = a > b ? 0 : 1;
  float s = max(a, b);
  if (s < -3. * uUnit) return page;
  s += (noise(px / (9. * uUnit)) - .5) * .5 * p.line;
  float soft = .35 + .35 / uDpr;
  vec3 fill = filling(i, side, px);
  if (i == 1 && uIntro > 0.) fill = mix(texture(uField, v).rgb, fill, smoothstep(.78, 1., uF));
  vec3 c = mix(page, fill * (1. + .05 * toothOf(rough)), smoothstep(-soft, soft, s));
  // where the painting has the colour of the page, only this keeps the letter together
  float line = smoothstep(1.5, .5, abs(s - .1) / (.62 * p.line));
  return mix(c, p.ink, line * .5);
}
void main() {
  vec2 px = vec2(v.x, 1. - v.y) * uRes;
  if (uF < 0.) { o = vec4(scene(0, px, 0.), 1); return; }   // nothing lands: the page alone
  vec2 m = texture(uMask, v).rg;
  float cover = max(smoothstep(.38, .62, m.r), smoothstep(.93, 1., uF));
  vec3 a = cover < 1. ? (uIntro > 0. ? texture(uField, v).rgb : scene(0, px, 0.)) : vec3(0);
  if (cover <= 0.) { o = vec4(a, 1); return; }
  vec3 b = scene(1, px, wetness(px));
  float wet = 1. - smoothstep(.72, 1., uF);
  float rim = smoothstep(.3, .52, m.r) * (1. - smoothstep(.52, .9, m.r));
  b *= 1. + (m.g / max(m.r, .02) - .5) * .13 * wet;
  b *= 1. - rim * .14 * wet;
  o = vec4(mix(a, b, cover), 1);
}`;

/** The first painting as a full window of broad dabs: what the site opens on. */
export const FIELD_FS = `${COMMON}${DABS}
in vec2 v;
out vec4 o;
uniform sampler2D uTex, uFlow;
uniform vec3 uGround;
uniform vec2 uCover;                       // share of the picture that fills the window, across and down
uniform float uAspect, uCells, uGrow;      // uGrow: 0 = bare page, 1 = every dab has landed
void main() {
  vec2 uv = .5 + (vec2(v.x, 1. - v.y) - .5) * uCover;
  float px = fwidth(uv.x);
  vec3 c = dabs(uTex, uFlow, uv, px, uAspect, uCells * .5, 19., clamp(uGrow * 1.6, 0., 1.), uGround);
  c = dabs(uTex, uFlow, uv, px, uAspect, uCells, 20., clamp(uGrow * 1.6 - .3, 0., 1.), c);
  o = vec4(dabs(uTex, uFlow, uv, px, uAspect, uCells * 2., 21., clamp(uGrow * 1.6 - .6, 0., .82), c), 1);
}`;
