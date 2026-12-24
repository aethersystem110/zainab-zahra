import { FLOOD } from '../../core/ground.ts';
import { COMMON, FULLSCREEN } from './common.ts';

export const BRUSH_ROWS = 16;
export const BRUSH_SIZE = [512, 1024] as const;
export const TRAIL = 48;

/** Draws sixteen different brush strokes once into a texture: coverage in red, bristles in green. */
export const BRUSH_VS = FULLSCREEN;
export const BRUSH_FS = `${COMMON}
in vec2 v;
out vec4 o;
void main() {
  float rows = ${BRUSH_ROWS}., row = floor(v.y * rows), s = row * 13.7 + 3.;
  float x = v.x, y = (fract(v.y * rows) * 2. - 1.) * 1.06;
  float bristle = noise(vec2(y * 7. + s, x * 1.6 + s * 2.)) * .65 + noise(vec2(y * 19. + s * 3., x * 2.6)) * .35;
  float w = pow(max(4. * x * (1. - x), 0.), .55) * (1. - .28 * x);
  w *= .86 + .3 * noise(vec2(x * 5. + s, s * 3.));
  float e = abs(y) / max(w, .001);
  float side = smoothstep(1., .86, e + (bristle - .5) * .35);
  float dry = smoothstep(.42, 1., x) * .62;
  o = vec4(side * smoothstep(dry - .1, dry + .1, bristle + .06), bristle, 0, 1);
}`;

/** Strokes land in the mask: red = covered by the next page, green = how thick the paint lies. */
export const STROKE_VS = `${COMMON}
uniform vec2 uRes;
uniform vec4 uFrom;     // the painting the strokes are thrown from: left, top, right, bottom
uniform float uF, uUnit, uNow;
uniform int uMode;      // 0 = the flood, 1 = strokes left by the pointer
uniform vec4 uGrid;     // columns, rows, cell size, layer
uniform vec4 uTrail[${TRAIL * 2}];
out vec2 q;
flat out float vRow, vTone, vDry;
float beyond(vec2 p) { return length(max(max(uFrom.xy - p, p - uFrom.zw), 0.)); }
void flood(out vec2 tail, out float len, out float wid, out float angle, out float k) {
  float cell = uGrid.z, layer = uGrid.w;
  vec2 id = vec2(gl_InstanceID % int(uGrid.x), gl_InstanceID / int(uGrid.x));
  vec4 h = rnd(id, 31. + layer * 3.), g = rnd(id, 57. + layer * 3.);
  vec2 at = (id - .5 + h.xy) * cell, out_ = at - (uFrom.xy + uFrom.zw) * .5;
  angle = atan(out_.y, out_.x) + (noise(at / (300. * uUnit)) * 2. - 1.) * 1.5 + (g.x - .5) * .7 + .5;
  len = cell * (2.3 + 1.5 * g.y);
  wid = cell * (.5 + .42 * g.z + .5 * step(1.5, layer));
  tail = at - vec2(cos(angle), sin(angle)) * len * .5;
  float birth = clamp(beyond(at) / (length(uRes) * ${FLOOD.reach}), 0., 1.) * ${FLOOD.spread} + h.z * ${FLOOD.scatter} + .06 * step(1.5, layer);
  k = clamp((uF - birth) / ${FLOOD.landing}, 0., 1.);
  vRow = floor(h.w * ${BRUSH_ROWS}.);
  vTone = h.z;
  vDry = 0.;
}
void pointer(out vec2 tail, out float len, out float wid, out float angle, out float k) {
  vec4 a = uTrail[gl_InstanceID * 2], b = uTrail[gl_InstanceID * 2 + 1];
  float age = uNow - b.y;
  tail = a.xy; angle = a.z; len = a.w; wid = b.x;
  k = b.x > 0. ? clamp(age / .16, 0., 1.) : 0.;
  vRow = floor(b.w * ${BRUSH_ROWS}.);
  vTone = b.w;
  vDry = clamp((age - .55) / .8, 0., 1.);
}
void main() {
  vec2 c = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1), tail;
  float len, wid, angle, k;
  if (uMode == 0) flood(tail, len, wid, angle, k); else pointer(tail, len, wid, angle, k);
  if (k <= 0. || vDry >= 1.) { gl_Position = vec4(2, 2, 0, 1); return; }
  k = 1. - (1. - k) * (1. - k);
  q = vec2(c.x, c.y);
  vec2 d = vec2(cos(angle), sin(angle));
  vec2 p = tail + d * c.x * k * len + vec2(-d.y, d.x) * (c.y - .5) * wid * 1.06;
  gl_Position = vec4(p.x / uRes.x * 2. - 1., 1. - p.y / uRes.y * 2., 0, 1);
}`;

export const STROKE_FS = `${COMMON}
in vec2 q;
flat in float vRow, vTone, vDry;
out vec4 o;
uniform sampler2D uBrush;
void main() {
  vec2 b = texture(uBrush, vec2(q.x, (vRow + .02 + q.y * .96) / ${BRUSH_ROWS}.)).rg;
  float cover = b.r * (vDry > 0. ? smoothstep(vDry * 1.15 - .12, vDry * 1.15, b.g) : 1.);
  if (cover < .01) discard;
  o = vec4(1, vTone, 0, cover);
}`;
