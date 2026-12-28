import { parseHex } from '../../core/colour.ts';
import { WASLI } from '../../core/paper.ts';

/** A colour as the shaders write it. */
const glsl = (hex: string): string => `vec3(${parseHex(hex).map((v) => v.toFixed(4)).join(', ')})`;

/** Shared by all programs: random numbers and smooth noise read from one small texture. */
export const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uNoise;
vec4 rnd(vec2 cell, float seed) {
  ivec2 p = ivec2(cell) + ivec2(int(seed) * 37, int(seed) * 101);
  return texelFetch(uNoise, p & 255, 0);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return texture(uNoise, (i + f + .5) / 256.).r;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 toLab(vec3 c) {
  c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  vec3 l = pow(mat3(.4122214708, .2119034982, .0883024619, .5363325363, .6806995451, .2817188376,
    .0514459929, .1073969566, .6299787005) * c, vec3(1. / 3.));
  return mat3(.2104542553, 1.9779984951, .0259040371, .793617785, -2.428592205, .7827717662,
    -.0040720468, .4505937099, -.808675766) * l;
}
`;

/** One triangle that covers the window. v runs from 0,0 at the bottom left to 1,1. */
export const FULLSCREEN = `${COMMON}
out vec2 v;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  v = p;
  gl_Position = vec4(p * 2. - 1., 0, 1);
}`;

/** A colour as it lies on wasli. rough: what PAPER_FS says about the place. */
export const ON_PAPER = `
uniform sampler2D uRough;
const vec3 WASLI = ${glsl(WASLI)};
float toothOf(vec4 rough) { return (rough.r - .5) * 2.8; }
// it is a thin wash: a little stronger in some places, and in others the paper shows through; the stronger the colour,
// the more even it lies, like gouache
vec3 onPaper(vec3 colour, vec4 rough) {
  float t = toothOf(rough), cloud = rough.g - .5, chalk = rough.b;
  vec3 off = colour - WASLI;
  vec3 c = WASLI + off * (1. + (.36 * cloud + .12 * t - .16 * chalk) / (1. + 3. * length(off)));
  return c * (1. + .036 * t + .016 * cloud + .007 * chalk) * (1. - .15 * rough.a);
}
`;

/**
 * Wasli: sheets of paper pasted together, rubbed with chalk and polished with a stone. It has a fine tooth, chalk that
 * stays in it in patches, a few fibres that lie in no order, and a speck here and there. It is drawn once for each size
 * of the window, because the paper does not move: tooth in red, clouds in green, chalk in blue, specks in alpha.
 */
export const PAPER_FS = `${COMMON}
in vec2 v;
out vec4 o;
uniform vec2 uRes;                         // CSS pixels
float tooth(vec2 p) {
  float grain = (noise(p * 1.13) - .5) * .8 + (noise(p * .47 + 31.) - .5) * .9;
  // the fibres turn from place to place, or they would look woven
  float way = 9.4 * noise(p / 47. + 5.);
  return grain + (noise(rot(way) * p * vec2(.09, .5) + 77.) - .5) * .5;
}
float chalk(vec2 p) {
  return smoothstep(.42, .78, noise(p / 31. + 19.) * .5 + noise(p / 12. + 7.) * .32 + noise(p / 4.7) * .18);
}
float specks(vec2 p) {
  vec2 cell = floor(p / 74.);
  vec4 h = rnd(cell, 5.);
  if (h.w < .72) return 0.;
  vec2 q = rot(h.z * 6.28) * (p - (cell + .15 + .7 * h.xy) * 74.);
  // most are dust, a few are short hairs
  float d = h.w > .95 ? length(vec2(max(abs(q.x) - 4.5, 0.), q.y + .02 * q.x * q.x - .3)) - .35 : length(q) - .45 - .5 * h.z;
  return (1. - smoothstep(-.4, .7, d)) * (.35 + .5 * h.z);
}
void main() {
  vec2 p = vec2(v.x, 1. - v.y) * uRes;
  o = vec4(tooth(p) / 2.8 + .5, noise(p / 83. + 11.) * .55 + noise(p / 211. + 3.) * .45, chalk(p), specks(p));
}`;

/** Paints a picture as overlapping brush dabs that follow its forms. */
export const DABS = `
float dabShape(vec2 q, vec4 h, float soft) {
  float a = atan(q.y, q.x);
  float edge = 1. - .14 * noise(vec2(a * 2.2 + h.x * 40., h.y * 30.));
  return smoothstep(edge, edge - soft, length(q));
}
// cells: dabs across the picture, grow: 0..1 how many of them have landed, px: size of a pixel in uv,
// cover: raised where a dab lies
vec3 dabs(sampler2D tex, sampler2D flow, vec2 uv, float px, float aspect, float cells, float seed, float grow, vec3 under, inout float cover) {
  vec2 stretch = vec2(1., aspect);
  vec2 g = uv * stretch * cells, id = floor(g);
  float soft = clamp(px * cells * 3., .06, .9);
  float texels = float(textureSize(tex, 0).x);
  float lod = max(0., log2(texels / cells) - .4);
  vec3 col = under;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = id + vec2(i, j);
    vec4 h = rnd(cell, seed);
    float k = clamp((grow * 1.35 - h.z) * 3., 0., 1.);
    if (k <= 0.) continue;
    k = 1. - (1. - k) * (1. - k);
    vec2 centre = cell + .5 + (h.xy - .5) * .72, at = centre / cells / stretch;
    vec3 f = textureLod(flow, at, 0.).rgb;
    vec2 dir = f.rg * 2. - 1.;
    float along = .5 * atan(dir.y, dir.x) + (h.w - .5) * .5;
    float turn = mix((h.w - .5) * 3., along, smoothstep(.05, .35, length(dir) * f.b));
    vec2 q = rot(-turn) * (g - centre) / (vec2(1., .58) * k * (.92 + .2 * h.w));
    float d = dabShape(q, h, soft);
    if (d <= 0.) continue;
    vec3 c = textureLod(tex, clamp(at, .002, .998), lod).rgb * (1. + (h.y - .5) * .12);
    col = mix(col, c, d);
    cover = max(cover, d);
  }
  return col;
}
vec3 dabs(sampler2D tex, sampler2D flow, vec2 uv, float px, float aspect, float cells, float seed, float grow, vec3 under) {
  float cover = 0.;
  return dabs(tex, flow, uv, px, aspect, cells, seed, grow, under, cover);
}
`;
