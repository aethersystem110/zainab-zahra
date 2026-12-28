import { RULED, type Frame } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import { NOWHERE, upperEdge, type Line, type Quad } from './edge.ts';
import { bind, UNIT, type Kit } from './kit.ts';
import type { FolioPaint, SceneDraw } from './scene.ts';
import { eyeOf, GRID } from './shaders/card.ts';

const edges = (rect: Rect, by = 0): Quad => ({
  l: rect.x - by, t: rect.y - by, r: rect.x + rect.w + by, b: rect.y + rect.h + by,
});

const union = (a: Quad, b: Quad): Quad => ({
  l: Math.min(a.l, b.l), t: Math.min(a.t, b.t), r: Math.max(a.r, b.r), b: Math.max(a.b, b.b),
});

/** A painting enlarged far beyond the window only needs the part one can see. */
const trimmed = (e: Quad, frame: Frame, flat: boolean): Quad =>
  flat
    ? { l: Math.max(e.l, -8), t: Math.max(e.t, -8), r: Math.min(e.r, frame.vw + 8), b: Math.min(e.b, frame.vh + 8) }
    : e;

const quadOf = (folio: FolioPaint, frame: Frame): Quad => {
  const { pose, line } = folio;
  const picture = edges(pose.picture, RULED * line + 2);
  const whole = pose.paperAlpha > 0 ? union(edges(pose.paper), picture) : picture;
  const flat = pose.bend === 0 && pose.turned === 0 && pose.tilt[0] === 0 && pose.tilt[1] === 0;
  return trimmed(whole, frame, flat);
};

const setColours = (kit: Kit, folio: FolioPaint): void => {
  const { gl } = kit;
  const at = kit.programs.card.at;
  gl.uniform3fv(at['uPage']!, folio.page);
  gl.uniform3fv(at['uName']!, folio.name);
  gl.uniform3fv(at['uInk']!, folio.ink);
  const only = folio.only;
  gl.uniform4f(at['uOnly']!, only?.lab[0] ?? 0, only?.lab[1] ?? 0, only?.lab[2] ?? 0, only?.amount ?? 0);
};

const setPictures = (kit: Kit, folio: FolioPaint): void => {
  const { gl, store } = kit;
  const { work } = folio.pose;
  const full = store.get(work, 'full');
  bind(gl, UNIT.uTex, store.get(work, 'card') ?? store.seed(work));
  bind(gl, UNIT.uFlow, store.flow(work));
  bind(gl, UNIT.uFull, full ?? kit.blank);
  gl.uniform1f(kit.programs.card.at['uFullShare']!, full ? folio.scan : 0);
};

/** `cut` is the upper edge of the folio in front, where this one ends. */
const drawFolio = (kit: Kit, folio: FolioPaint, frame: Frame, cut: Line): void => {
  const { gl } = kit;
  const at = kit.programs.card.at;
  const { pose } = folio;
  const q = quadOf(folio, frame);
  const [w, h] = [q.r - q.l, q.b - q.t];
  if (w <= 0 || h <= 0) return;
  const [cx, cy] = [q.l + w / 2, q.t + h / 2];
  const relative = (r: Rect): [number, number, number, number] => [r.x - cx, r.y - cy, r.x + r.w - cx, r.y + r.h - cy];
  gl.uniform4f(at['uQuad']!, cx, cy, w, h);
  gl.uniform2f(at['uCut']!, ...cut);
  gl.uniform2f(at['uSides']!, ...pose.sides);
  gl.uniform4f(at['uPaper']!, ...relative(pose.paper));
  gl.uniform4f(at['uPicture']!, ...relative(pose.picture));
  gl.uniform2f(at['uTilt']!, ...pose.tilt);
  gl.uniform1f(at['uBend']!, pose.bend);
  gl.uniform1f(at['uTurn']!, pose.turned * Math.PI);
  gl.uniform1f(at['uBack']!, pose.turned > 0.5 ? 1 : 0);
  gl.uniform1f(at['uPaperAlpha']!, pose.paperAlpha);
  gl.uniform1f(at['uAlpha']!, pose.alpha);
  gl.uniform1f(at['uCome']!, pose.come);
  gl.uniform1f(at['uAspect']!, folio.aspect);
  gl.uniform1f(at['uLine']!, folio.line);
  gl.uniform1f(at['uDetail']!, folio.detail);
  gl.uniform1f(at['uLoose']!, folio.loose);
  setColours(kit, folio);
  setPictures(kit, folio);
  const rows = Math.ceil(Math.min(1, pose.visible) * GRID[1]);
  gl.drawElements(gl.TRIANGLES, rows * GRID[0] * 6, gl.UNSIGNED_SHORT, 0);
};

/** Where a folio is cut off by the next one, which lies in front of it. */
const cutBy = (nearer: FolioPaint | undefined, folio: FolioPaint, frame: Frame): Line =>
  nearer && folio.pose.bottom !== null ? upperEdge(nearer.pose, quadOf(nearer, frame), eyeOf(frame)) : NOWHERE;

export const drawFolios = (kit: Kit, { folios, frame, air }: SceneDraw): void => {
  const { gl, programs } = kit;
  gl.useProgram(programs.card.handle);
  gl.bindVertexArray(kit.mesh);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform2f(programs.card.at['uRes']!, frame.vw, frame.vh);
  gl.uniform1f(programs.card.at['uEye']!, eyeOf(frame));
  gl.uniform4f(programs.card.at['uAir']!, ...air.colour, air.amount);
  folios.forEach((folio, i) => {
    if (folio.pose.alpha > 0 && folio.pose.visible > 0) drawFolio(kit, folio, frame, cutBy(folios[i + 1], folio, frame));
  });
};
