import type { Target } from './gl.ts';
import type { Kit } from './kit.ts';
import type { SceneDraw } from './scene.ts';
import { TRAIL } from './shaders/strokes.ts';
import { trailData } from './trail.ts';

/** Two layers of strokes, the second finer and later, so that no gaps stay open. */
const LAYERS = [
  { size: 46, layer: 1 },
  { size: 34, layer: 2 },
] as const;

const drawFlood = (kit: Kit, scene: SceneDraw): void => {
  const { gl, programs } = kit;
  const at = programs.stroke.at;
  gl.uniform1i(at['uMode']!, 0);
  for (const { size, layer } of LAYERS) {
    const cell = size * scene.frame.unit;
    const columns = Math.ceil(scene.frame.vw / cell) + 2;
    const rows = Math.ceil(scene.frame.vh / cell) + 2;
    gl.uniform4f(at['uGrid']!, columns, rows, cell, layer);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, columns * rows);
  }
};

/** Where the next page covers the old one: strokes of the flood and strokes of the pointer. */
export const drawMask = (kit: Kit, scene: SceneDraw, target: Target): void => {
  const { gl, programs } = kit;
  const at = programs.stroke.at;
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
  gl.viewport(0, 0, target.w, target.h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(programs.stroke.handle);
  gl.bindVertexArray(kit.none);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const { x, y, w, h } = scene.source;
  gl.uniform2f(at['uRes']!, scene.frame.vw, scene.frame.vh);
  gl.uniform4f(at['uFrom']!, x, y, x + w, y + h);
  gl.uniform1f(at['uF']!, scene.f);
  gl.uniform1f(at['uUnit']!, scene.frame.unit);
  gl.uniform1f(at['uNow']!, scene.now);
  if (scene.f > 0) drawFlood(kit, scene);
  if (scene.trail && scene.trail.strokes.length > 0) {
    gl.uniform1i(at['uMode']!, 1);
    gl.uniform4fv(at['uTrail']!, trailData(scene.trail));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, TRAIL);
  }
};
