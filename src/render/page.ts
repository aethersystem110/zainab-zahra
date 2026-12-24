import { halvesFor, pictureOn, placeWords, type Frame, type PlacedWord } from '../core/layout.ts';
import type { Rect } from '../core/math.ts';
import { bind, UNIT, type Kit } from './kit.ts';
import type { PageDraw, SceneDraw } from './scene.ts';

/** The window a page is drawn into, in real pixels. */
export interface Surface {
  readonly w: number;
  readonly h: number;
}

const setPage = (kit: Kit, frame: Frame, index: 0 | 1, page: PageDraw, lens: SceneDraw['lens'] | null): void => {
  const { gl, programs, sheet, works, store } = kit;
  const at = (name: string): WebGLUniformLocation | null => programs.ground.at[`uPage[${index}].${name}`] ?? null;
  const work = works[page.work]!;
  const placed = placeWords(sheet, page.script, frame);
  const spots = [work.letters.left, work.letters.right] as const;
  const halves = halvesFor(page.script, frame);
  const letters = store.get(page.work, 'letters');
  const across = pictureOn(frame.folio, work.aspect).w * work.letters.zoom;
  gl.uniform3fv(at('page'), page.page);
  gl.uniform3fv(at('name'), page.name);
  gl.uniform3fv(at('ink'), page.ink);
  gl.uniform4fv(at('word'), placed.flatMap(({ rect: r }) => [r.x, r.y, r.w, r.h]));
  gl.uniform2fv(at('cell'), placed.flatMap(({ cell }) => [...cell]));
  gl.uniform4fv(at('spot'), halves.flatMap((half) => [spots[half]!.u, spots[half]!.v, half, 0]));
  gl.uniform4f(at('span'), work.letters.left.w, work.letters.left.h, across, letters ? 1 : 0);
  gl.uniform4f(at('lens'), lens?.u ?? 0, lens?.v ?? 0, work.aspect, lens?.amount ?? 0);
  gl.uniform1f(at('alpha'), page.words);
  bind(gl, index === 0 ? UNIT.uLetters0 : UNIT.uLetters1, letters ?? kit.blank);
  if (index === 0) bind(gl, UNIT.uLens0, store.get(page.work, 'full') ?? store.get(page.work, 'card') ?? kit.blank);
};

/** Limits drawing to one rectangle of the window. */
const only = (kit: Kit, frame: Frame, surface: Surface, r: Rect): void => {
  const kx = surface.w / frame.vw;
  const ky = surface.h / frame.vh;
  const left = Math.max(0, Math.floor(r.x * kx));
  const bottom = Math.max(0, Math.floor((frame.vh - r.y - r.h) * ky));
  const right = Math.min(surface.w, Math.ceil((r.x + r.w) * kx));
  const top = Math.min(surface.h, Math.ceil((frame.vh - r.y) * ky));
  kit.gl.scissor(left, bottom, Math.max(0, right - left), Math.max(0, top - bottom));
};

/** At rest only the two words need work; the rest of the window is one flat colour. */
const drawQuietPage = (kit: Kit, scene: SceneDraw, surface: Surface, words: readonly PlacedWord[]): void => {
  const { gl } = kit;
  const [r, g, b] = scene.from.page;
  gl.clearColor(r, g, b, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (scene.from.words <= 0) return;
  gl.enable(gl.SCISSOR_TEST);
  for (const word of words) {
    only(kit, scene.frame, surface, word.rect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.disable(gl.SCISSOR_TEST);
};

/** The page and her name, and what lands on top of them. */
export const drawPage = (kit: Kit, scene: SceneDraw, surface: Surface): void => {
  const { gl, programs, sheet } = kit;
  const at = programs.ground.at;
  gl.useProgram(programs.ground.handle);
  gl.bindVertexArray(kit.none);
  gl.disable(gl.BLEND);
  gl.uniform2f(at['uRes']!, scene.frame.vw, scene.frame.vh);
  gl.uniform1f(at['uUnit']!, scene.frame.unit);
  gl.uniform1f(at['uDpr']!, surface.w / scene.frame.vw);
  gl.uniform1f(at['uF']!, scene.to ? scene.f : -1);
  gl.uniform1f(at['uIntro']!, scene.field ? 1 : 0);
  gl.uniform2f(at['uSheet']!, sheet.cell.w, sheet.cell.spread);
  setPage(kit, scene.frame, 0, scene.from, scene.lens);
  if (scene.to) {
    setPage(kit, scene.frame, 1, scene.to, null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return;
  }
  drawQuietPage(kit, scene, surface, placeWords(sheet, scene.from.script, scene.frame));
};
