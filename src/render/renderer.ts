import type { Frame } from '../core/layout.ts';
import { drawFolios } from './folios.ts';
import { createTarget, deleteTarget, type Gl, type Target } from './gl.ts';
import { bind, UNIT, type Kit } from './kit.ts';
import { drawMask } from './mask.ts';
import { drawPage, type Surface } from './page.ts';
import type { SceneDraw } from './scene.ts';

export interface Renderer {
  /** Fits the canvas to the window. */
  readonly resize: (frame: Frame, ratio: number) => void;
  /** quality 1 = every pixel of the screen, 0.5 = half as many across, for slow machines in motion. */
  readonly draw: (scene: SceneDraw, quality: number) => void;
}

/** More pixels than this help nobody and cost a lot. */
const MOST_PIXELS = 8.6e6;
const MASK_PIXELS = 1.3e6;
/** While its dabs still land the opening is painted anew for every frame, so it has to be quick. */
const FIELD_PIXELS = { landing: 0.62e6, landed: 1.5e6 } as const;
/** Width of one dab of the opening field, in CSS pixels on a laptop. */
const FIELD_DAB = 104;

const fitted = (frame: Frame, most: number): { w: number; h: number } => {
  const k = Math.min(1, Math.sqrt(most / (frame.vw * frame.vh)));
  return { w: Math.max(2, Math.round(frame.vw * k)), h: Math.max(2, Math.round(frame.vh * k)) };
};

export const createRenderer = (kit: Kit): Renderer => {
  const { gl } = kit;
  const canvas = gl.canvas as HTMLCanvasElement;
  let mask: Target | null = null;
  let field: Target | null = null;
  let rough: Target | null = null;
  let paper: Target | null = null;
  let painted = '';

  const remake = (old: Target | null, w: number, h: number, format: 'RG8' | 'RGBA8'): Target => {
    if (old && old.w === w && old.h === h) return old;
    if (old) deleteTarget(gl, old);
    return createTarget(gl, w, h, format);
  };

  const resize = (frame: Frame, ratio: number): void => {
    const k = Math.min(ratio, 2, Math.sqrt(MOST_PIXELS / (frame.vw * frame.vh)));
    canvas.width = Math.max(1, Math.round(frame.vw * k));
    canvas.height = Math.max(1, Math.round(frame.vh * k));
    const size = fitted(frame, MASK_PIXELS);
    mask = remake(mask, size.w, size.h, 'RG8');
    bind(gl, UNIT.uMask, mask.texture);
    if (rough) deleteTarget(gl, rough);
    rough = null;
    painted = '';
    if (paper) deleteTarget(gl, paper);
    paper = createTarget(gl, canvas.width, canvas.height, 'RGBA8', { repeat: true });
    bind(gl, UNIT.uRough, paper.texture);
    drawPaper(kit, frame, paper);
  };

  /** The opening is painted into a picture of its own, and only again while its dabs still land. */
  const paintField = (scene: SceneDraw): void => {
    if (!scene.field) return;
    const key = `${scene.field.work}:${scene.field.grow}`;
    if (key === painted) return;
    painted = key;
    const size = fitted(scene.frame, scene.field.grow < 1 ? FIELD_PIXELS.landing : FIELD_PIXELS.landed);
    field = remake(field, size.w, size.h, 'RGBA8');
    bind(gl, UNIT.uField, field.texture);
    drawField(kit, scene, field);
  };

  const surfaceFor = (quality: number): Surface & { readonly buffer: WebGLFramebuffer | null } => {
    if (quality >= 1) return { w: canvas.width, h: canvas.height, buffer: null };
    rough ??= createTarget(gl, canvas.width, canvas.height, 'RGBA8');
    return { w: Math.round(canvas.width * quality), h: Math.round(canvas.height * quality), buffer: rough.buffer };
  };

  const draw = (scene: SceneDraw, quality: number): void => {
    if (!mask) return;
    paintField(scene);
    if (scene.to) drawMask(kit, scene, mask);
    const surface = surfaceFor(quality);
    gl.bindFramebuffer(gl.FRAMEBUFFER, surface.buffer);
    gl.viewport(0, 0, surface.w, surface.h);
    drawPage(kit, scene, surface);
    drawFolios(kit, scene);
    if (surface.buffer) enlarge(gl, surface, canvas);
  };

  return { resize, draw };
};

/** Copies a roughly drawn frame to the screen. */
const enlarge = (gl: Gl, from: Surface & { readonly buffer: WebGLFramebuffer | null }, to: HTMLCanvasElement): void => {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.buffer);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  gl.blitFramebuffer(0, 0, from.w, from.h, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

/** The paper of all pages. It lies still, so it is made once for each size of the window. */
const drawPaper = ({ gl, programs, none }: Kit, frame: Frame, target: Target): void => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
  gl.viewport(0, 0, target.w, target.h);
  gl.disable(gl.BLEND);
  gl.useProgram(programs.paper.handle);
  gl.bindVertexArray(none);
  gl.uniform2f(programs.paper.at['uRes']!, frame.vw, frame.vh);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

const drawField = (kit: Kit, scene: SceneDraw, target: Target): void => {
  const { gl, programs, works, store } = kit;
  const at = programs.field.at;
  const { work, grow } = scene.field!;
  const { vw, vh, unit } = scene.frame;
  const { aspect } = works[work]!;
  const wide = vw / vh > 1 / aspect;
  const cover = wide ? [1, vh / vw / aspect] : [(vw / vh) * aspect, 1];
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
  gl.viewport(0, 0, target.w, target.h);
  gl.disable(gl.BLEND);
  gl.useProgram(programs.field.handle);
  gl.bindVertexArray(kit.none);
  bind(gl, UNIT.uTex, store.seed(work));
  bind(gl, UNIT.uFlow, kit.blank);
  gl.uniform3fv(at['uGround']!, scene.from.page);
  gl.uniform2f(at['uCover']!, cover[0]!, cover[1]!);
  gl.uniform1f(at['uAspect']!, aspect);
  gl.uniform1f(at['uCells']!, vw / cover[0]! / (FIELD_DAB * unit));
  gl.uniform1f(at['uGrow']!, grow);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
};
