import { mountedAt, type Frame } from '../core/layout.ts';
import { clamp } from '../core/math.ts';
import { halvesFor, nameAt, placeWords, type Name } from '../core/name.ts';
import { bind, UNIT, type Kit } from './kit.ts';
import type { PageDraw, SceneDraw } from './scene.ts';

/** The window a page is drawn into, in real pixels. */
export interface Surface {
  readonly w: number;
  readonly h: number;
}

const nameOn = ({ sheet }: Kit, frame: Frame, page: PageDraw): Name =>
  placeWords(sheet, page.script, frame, page.front, page.corner);

const setPage = (kit: Kit, frame: Frame, index: 0 | 1, page: PageDraw, lens: SceneDraw['lens'] | null): void => {
  const { gl, programs, sheet, works, store } = kit;
  const at = (name: string): WebGLUniformLocation | null => programs.ground.at[`uPage[${index}].${name}`] ?? null;
  const work = works[page.work]!;
  const placed = nameOn(kit, frame, page);
  // the painting inside the letters and their outline shrink with them
  const size = placed[0].rect.w / nameAt(sheet, page.script, frame, page.front)[0].rect.w;
  const spots = [work.letters.left, work.letters.right] as const;
  const halves = halvesFor(page.script, frame);
  const letters = store.get(page.work, 'letters');
  const across = mountedAt(frame, work.aspect).w * work.letters.zoom * size;
  gl.uniform3fv(at('page'), page.page);
  gl.uniform3fv(at('paint'), page.paint);
  gl.uniform3fv(at('name'), page.name);
  gl.uniform3fv(at('ink'), page.ink);
  gl.uniform4fv(at('word'), placed.flatMap(({ rect: r }) => [r.x, r.y, r.w, r.h]));
  gl.uniform2fv(at('cell'), placed.flatMap(({ cell }) => [...cell]));
  gl.uniform4fv(at('spot'), halves.flatMap((half, i) =>
    [spots[half]!.u, spots[half]!.v, half, placed[i]!.written.w * (half - 0.5)]));
  gl.uniform4f(at('span'), work.letters.left.w, work.letters.left.h, across, letters ? page.filled : 0);
  gl.uniform4f(at('lens'), lens?.u ?? 0, lens?.v ?? 0, work.aspect, lens?.amount ?? 0);
  gl.uniform1f(at('line'), frame.unit * clamp(size, 0.6, 1));
  bind(gl, index === 0 ? UNIT.uLetters0 : UNIT.uLetters1, letters ?? kit.blank);
  if (index === 0) bind(gl, UNIT.uLens0, store.get(page.work, 'full') ?? store.get(page.work, 'card') ?? kit.blank);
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
  setPage(kit, scene.frame, 0, scene.from, scene.lens);
  if (scene.to) setPage(kit, scene.frame, 1, scene.to, null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
