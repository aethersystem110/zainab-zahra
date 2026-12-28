import { KEPT } from '../../core/colour.ts';
import { COMMON, DABS, ON_PAPER } from './common.ts';

export const GRID = [20, 28] as const;

/** How far the eye is from the page, in CSS pixels. */
export const eyeOf = (frame: { readonly vh: number }): number => 1.7 * Math.max(frame.vh, 700);

/** A sheet of paper that can bend, tilt towards the pointer and turn over. */
export const CARD_VS = `${COMMON}
layout(location = 0) in vec2 a;
uniform vec2 uRes, uTilt;
uniform vec4 uQuad;                        // centre and size, in CSS pixels
uniform float uBend, uTurn, uEye;
out vec2 vP, vPx;
out float vShade;
void main() {
  vec2 q = (a - .5) * uQuad.zw;
  vP = q;
  float by = a.y * 2. - 1.;
  float z = uBend * uQuad.w * .16 * (1. - by * by);
  q.y += uBend * uQuad.w * .03 * by * by;
  float ax = uTilt.x + uTurn, c = cos(ax), s = sin(ax);
  vec3 p = vec3(q.x * c - z * s, q.y * cos(uTilt.y), z * c + q.x * s - q.y * sin(uTilt.y));
  float k = uEye / (uEye - p.z);
  vec2 px = uQuad.xy + p.xy * k;
  vPx = px;
  vShade = uBend * by * .4 + uTilt.x * .5 - uTilt.y * .5 - abs(sin(uTurn)) * .3;
  gl_Position = vec4(px.x / uRes.x * 2. - 1., 1. - px.y / uRes.y * 2., 0, 1);
}`;

const LIKENESS = `(toLab(c) - uOnly.xyz) * vec3(${KEPT.weights.join(', ')})`;

export const CARD_FS = `${COMMON}${DABS}${ON_PAPER}
in vec2 vP, vPx;
in float vShade;
out vec4 o;
uniform sampler2D uTex, uFlow, uFull, uWords;
uniform vec4 uPaper, uPicture;             // left, top, right, bottom, relative to the quad's centre
uniform vec3 uPage, uName, uInk;
uniform float uPaperAlpha, uAlpha, uAspect, uLine, uDetail, uFullShare, uBack, uLoose;
uniform float uCome;                       // how much of it has been painted on the page
uniform vec4 uOnly;                        // OKLab of the one colour to keep, amount
uniform vec4 uAir;                         // the colour a racing folio takes, amount
uniform vec2 uRes;
uniform vec2 uCut;                         // upper edge of the folio in front: its height at x = 0, its slope
uniform vec2 uSides;                       // its left and right edge: beside it nothing is hidden
float outside(vec2 p, vec4 r) { vec2 d = max(r.xy - p, p - r.zw); return max(d.x, d.y); }
// Catmull-Rom: keeps the scan crisp when one of its pixels covers several of the screen's
vec3 enlarged(vec2 uv) {
  vec2 size = vec2(textureSize(uFull, 0)), at = uv * size, mid = floor(at - .5) + .5, f = at - mid;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
  vec2 p0 = (mid - 1.) / size, p3 = (mid + 2.) / size, p12 = (mid + w2 / w12) / size;
  vec4 c = vec4(textureLod(uFull, p12, 0.).rgb, 1.) * w12.x * w12.y;
  c += vec4(textureLod(uFull, vec2(p12.x, p0.y), 0.).rgb, 1.) * w12.x * w0.y;
  c += vec4(textureLod(uFull, vec2(p0.x, p12.y), 0.).rgb, 1.) * w0.x * w12.y;
  c += vec4(textureLod(uFull, vec2(p3.x, p12.y), 0.).rgb, 1.) * w3.x * w12.y;
  c += vec4(textureLod(uFull, vec2(p12.x, p3.y), 0.).rgb, 1.) * w12.x * w3.y;
  return clamp(c.rgb / c.a, 0., 1.);
}
vec3 photograph(vec2 uv, vec2 dx, vec2 dy) {
  vec3 card = textureGrad(uTex, uv, dx * .66, dy * .66).rgb;
  if (uFullShare <= 0.) return card;
  float texel = length(dx) * float(textureSize(uFull, 0).x);
  vec3 scan = texel < .8 ? enlarged(uv) : textureGrad(uFull, uv, dx * .7, dy * .7).rgb;
  return mix(card, scan, uFullShare);
}
vec3 paint(vec2 uv, vec2 dx, vec2 dy) {
  float level = clamp(uDetail, 0., 5.);
  vec3 photo = level > 4. ? photograph(uv, dx, dy) : vec3(0);
  if (level >= 5.) return photo;
  float px = length(dx) + length(dy) * .5, texels = float(textureSize(uTex, 0).x);
  float base = min(floor(level), 4.), share = level - base, coarse = max(base - 1., 0.);
  vec3 c = textureLod(uTex, uv, max(0., log2(texels / (6. * exp2(coarse))) + .3)).rgb;
  c = dabs(uTex, uFlow, uv, px, uAspect, 6. * exp2(coarse), 20. + coarse, 1., c);
  if (base >= 1.) c = dabs(uTex, uFlow, uv, px, uAspect, 6. * exp2(base), 20. + base, base < 4. ? share : 1., c);
  return mix(c, photo, smoothstep(4., 5., level));
}
// one dab after the other lands on the page
float landed(vec2 uv, float px) {
  float cover = smoothstep(.85, 1., uCome);
  dabs(uTex, uFlow, uv, px, uAspect, 12., 21., uCome, vec3(0), cover);
  return cover;
}
// but first the lines are ruled around their place, every side from one corner to the next
float ruled(vec2 p, vec4 r) {
  vec2 d = max(r.xy - p, p - r.zw), t = (p - r.xy) / (r.zw - r.xy);
  float way = d.y > d.x ? (t.y < .5 ? t.x : 1. - t.x) : (t.x > .5 ? t.y : 1. - t.y);
  return step(way, uCome * 2.6);
}
// her name in dust script inside the ruled line, readable only when the painting is enlarged
float dust(vec2 p, vec4 r, float band, float across, float px) {
  vec2 mid = (r.xy + r.zw) * .5, d = max(r.xy - p, p - r.zw);
  bool flat_ = d.y > d.x;
  float along = flat_ ? p.x - mid.x : p.y - mid.y, run = band * 1.25, i = floor(along / run);
  vec2 local = vec2(fract(along / run), .5 + across * .5);
  if (!flat_) local = vec2(p.x > mid.x ? local.x : 1. - local.x, local.y);
  float cell = mod(i, 2.) < .5 ? 1. : 0.;
  if (!flat_ && p.x < mid.x) cell = 1. - cell;
  vec2 uv = (vec2(cell, 1.) + clamp(vec2(local.x, .5 + (local.y - .5) * 1.12), .004, .996)) * .5;
  float s = textureLod(uWords, uv, 0.).r - .50196;
  return smoothstep(-1., 1., s * 96.4 * run / (1024. * px));
}
void main() {
  float w = max(fwidth(vP.x) + fwidth(vP.y), .0001) * .5;
  float dp = outside(vP, uPicture), sheet = clamp(.5 - outside(vP, uPaper) / w, 0., 1.) * uPaperAlpha;
  float frame = clamp(.5 - (dp - 7. * uLine) / w, 0., 1.);
  // one pixel below that edge, so that no page shines through between the two
  float above = clamp(1.5 + (uCut.x + uCut.y * vPx.x - vPx.y) / max(fwidth(vPx.y), .0001), 0., 1.);
  float beside = clamp(.5 + max(uSides.x - vPx.x, vPx.x - uSides.y) / max(fwidth(vPx.x), .0001), 0., 1.);
  float cover = max(sheet, frame) * max(above, beside);
  if (cover <= 0.) discard;
  vec3 page = onPaper(uPage, texture(uRough, (vP - uPicture.xy) / uRes)), col = page;
  vec2 at = (vP - uPicture.xy) / (uPicture.zw - uPicture.xy), dx = dFdx(at), dy = dFdy(at);
  if (dp <= w && uBack < .5) {
    vec3 c = paint(clamp(at, 0., 1.), dx, dy);
    if (uOnly.w > 0.) c = mix(c, page, uOnly.w * smoothstep(${KEPT.from}, ${KEPT.to}, length(${LIKENESS})));
    col = mix(col, c, clamp(.5 - dp / w, 0., 1.));
  }
  float band = clamp(.5 + (1.1 * uLine - abs(dp - 3.2 * uLine)) / w, 0., 1.);
  float outer = clamp(.5 + (.45 * uLine - abs(dp - 6.4 * uLine)) / w, 0., 1.);
  float inner = clamp(.5 + (.45 * uLine - abs(dp - .4 * uLine)) / w, 0., 1.);
  float size = 2.2 * uLine / w;
  vec3 line = uName;
  if (size > 8. && band > 0.) line = mix(uName, uInk, .9 * smoothstep(8., 15., size) * dust(vP, uPicture, 2.2 * uLine, (dp - 3.2 * uLine) / (1.1 * uLine), w));
  col = mix(col, line, band);
  col = mix(col, uInk, max(outer, inner) * .75);
  // the margin of the folio in front is the page itself, so it only takes light while it moves
  float margin = smoothstep(-w, w, dp - 7. * uLine);
  col *= 1. + clamp(vShade, -.3, .3) * mix(1., uLoose, margin) * (1. - uAir.w);
  col = mix(col, uAir.rgb, uAir.w);
  float alpha = uAlpha * cover;
  if (uCome < 1.) alpha *= dp <= 0. ? landed(clamp(at, 0., 1.), length(dx) + length(dy) * .5) : ruled(vP, uPicture);
  o = vec4(col * alpha, alpha);
}`;
