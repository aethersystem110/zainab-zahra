import type { Frame } from '../core/layout.ts';
import { nameAt, widthInLetters } from '../core/name.ts';
import { bind, UNIT, type Kit } from './kit.ts';
import type { PageDraw, SceneDraw } from './scene.ts';

/** Unit of the thin line around her letters, as a share of the one for everything else that is drawn. */
const OUTLINE = 0.6;

/** The window a page is drawn into, in real pixels. */
export interface Surface {
  readonly w: number;
  readonly h: number;
}

const setPage = (kit: Kit, frame: Frame, index: 0 | 1, page: PageDraw): void => {
  const { gl, programs, sheet, works, store } = kit;
  const at = (name: string): WebGLUniformLocation | null => programs.ground.at[`uPage[${index}].${name}`] ?? null;
  const work = works[page.work]!;
  const placed = nameAt(sheet, page.script, frame);
  const spots = [work.letters.left, work.letters.right] as const;
  const letters = store.get(page.work, 'letters');
  const across = placed[0].em * widthInLetters(page.script, frame, work.aspect) * work.letters.zoom;
  gl.uniform3fv(at('page'), page.page);
  gl.uniform3fv(at('paint'), page.paint);
  gl.uniform3fv(at('name'), page.name);
  gl.uniform3fv(at('ink'), page.ink);
  gl.uniform4fv(at('word'), placed.flatMap(({ rect: r }) => [r.x, r.y, r.w, r.h]));
  gl.uniform2fv(at('cell'), placed.flatMap(({ cell }) => [...cell]));
  gl.uniform2fv(at('spot'), spots.flatMap(({ u, v }) => [u, v]));
  gl.uniform4f(at('span'), work.letters.left.w, work.letters.left.h, across, letters ? page.filled : 0);
  gl.uniform1f(at('line'), frame.unit * OUTLINE);
  bind(gl, index === 0 ? UNIT.uLetters0 : UNIT.uLetters1, letters ?? kit.blank);
};

/** The page and her name, and what lands on top of them. */
export const drawPage = (kit: Kit, scene: SceneDraw, surface: Surface): void => {
  const { gl, programs, sheet } = kit;
  const at = programs.ground.at;
  const { x, y, w, h } = scene.source;
  gl.useProgram(programs.ground.handle);
  gl.bindVertexArray(kit.none);
  gl.disable(gl.BLEND);
  gl.uniform2f(at['uRes']!, scene.frame.vw, scene.frame.vh);
  gl.uniform4f(at['uFrom']!, x, y, x + w, y + h);
  gl.uniform1f(at['uUnit']!, scene.frame.unit);
  gl.uniform1f(at['uDpr']!, surface.w / scene.frame.vw);
  gl.uniform1f(at['uF']!, scene.to ? scene.f : -1);
  gl.uniform1f(at['uIntro']!, scene.field ? 1 : 0);
  gl.uniform1f(at['uWritten']!, scene.written);
  gl.uniform2f(at['uSheet']!, sheet.cell.w, sheet.cell.spread);
  setPage(kit, scene.frame, 0, scene.from);
  if (scene.to) setPage(kit, scene.frame, 1, scene.to);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
