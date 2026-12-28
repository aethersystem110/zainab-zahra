import type { WordSheet } from '../core/name.ts';
import type { Work } from '../core/types.ts';
import { createPrograms, createTarget, textureFromBytes, type Gl, type Program } from './gl.ts';
import { NOISE_SIZE, noiseBytes } from './noise.ts';
import { CARD_FS, CARD_VS, GRID } from './shaders/card.ts';
import { FULLSCREEN, PAPER_FS } from './shaders/common.ts';
import { FIELD_FS, GROUND_FS, GROUND_VS } from './shaders/ground.ts';
import { BRUSH_FS, BRUSH_SIZE, BRUSH_VS, STROKE_FS, STROKE_VS } from './shaders/strokes.ts';
import type { Store } from './store.ts';

/** Each picture has its fixed place, so programs are told only once where to look. */
export const UNIT = {
  uNoise: 0, uWords: 1, uMask: 2, uField: 3, uLetters0: 4, uLetters1: 5,
  uLens0: 6, uTex: 7, uFlow: 8, uFull: 9, uBrush: 10, uRough: 11,
} as const;

type ProgramName = 'brush' | 'paper' | 'stroke' | 'ground' | 'field' | 'card';

/** What every drawing step needs. */
export interface Kit {
  readonly gl: Gl;
  readonly programs: Readonly<Record<ProgramName, Program>>;
  readonly sheet: WordSheet;
  readonly works: readonly Work[];
  readonly store: Store;
  readonly brush: WebGLTexture;
  readonly blank: WebGLTexture;
  /** A flat sheet of GRID[0] x GRID[1] tiles, stored row by row from the top. */
  readonly mesh: WebGLVertexArrayObject;
  /** The empty geometry for programs that make up their own corners. */
  readonly none: WebGLVertexArrayObject;
}

export const bind = (gl: Gl, unit: number, texture: WebGLTexture): void => {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
};

const vertexArray = (gl: Gl): WebGLVertexArrayObject => {
  const array = gl.createVertexArray();
  if (!array) throw new Error('The browser refused to make a mesh.');
  gl.bindVertexArray(array);
  return array;
};

const createMesh = (gl: Gl): WebGLVertexArrayObject => {
  const [columns, rows] = GRID;
  const points = Array.from({ length: (columns + 1) * (rows + 1) }, (_, i) => [
    (i % (columns + 1)) / columns, Math.floor(i / (columns + 1)) / rows,
  ]).flat();
  const corners = Array.from({ length: columns * rows }, (_, i) => {
    const a = Math.floor(i / columns) * (columns + 1) + (i % columns);
    const b = a + columns + 1;
    return [a, a + 1, b, a + 1, b + 1, b];
  }).flat();
  const array = vertexArray(gl);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(corners), gl.STATIC_DRAW);
  return array;
};

/** Paints the sixteen brush strokes once. Everything later is a copy of one of them. */
const bakeBrush = (gl: Gl, program: Program): WebGLTexture => {
  const target = createTarget(gl, BRUSH_SIZE[0], BRUSH_SIZE[1], 'RG8');
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
  gl.viewport(0, 0, target.w, target.h);
  gl.disable(gl.BLEND);
  gl.useProgram(program.handle);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(target.buffer);
  return target.texture;
};

export const createKit = (
  gl: Gl, sheet: WordSheet, works: readonly Work[], store: Store,
): Kit => {
  const programs = createPrograms(gl, {
    brush: [BRUSH_VS, BRUSH_FS],
    paper: [FULLSCREEN, PAPER_FS],
    stroke: [STROKE_VS, STROKE_FS],
    ground: [GROUND_VS, GROUND_FS],
    field: [FULLSCREEN, FIELD_FS],
    card: [CARD_VS, CARD_FS],
  });
  for (const program of Object.values(programs)) {
    gl.useProgram(program.handle);
    for (const [name, unit] of Object.entries(UNIT)) {
      const at = program.at[name];
      if (at) gl.uniform1i(at, unit);
    }
  }
  gl.disable(gl.DEPTH_TEST);
  const mesh = createMesh(gl);
  const none = vertexArray(gl);
  const blank = textureFromBytes(gl, 1, 1, new Uint8Array([128, 128, 0, 255]));
  for (const unit of Object.values(UNIT)) bind(gl, unit, blank);
  // until the letters of her name are there, every spot lies far outside of them
  bind(gl, UNIT.uWords, textureFromBytes(gl, 1, 1, new Uint8Array([0, 0, 0, 255])));
  bind(gl, UNIT.uNoise, textureFromBytes(gl, NOISE_SIZE, NOISE_SIZE, noiseBytes(), { repeat: true }));
  const brush = bakeBrush(gl, programs.brush);
  bind(gl, UNIT.uBrush, brush);
  return { gl, programs, sheet, works, store, brush, blank, mesh, none };
};
