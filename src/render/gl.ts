export type Gl = WebGL2RenderingContext;

export interface Program {
  readonly handle: WebGLProgram;
  readonly at: Readonly<Record<string, WebGLUniformLocation>>;
}

const compile = (gl: Gl, type: number, source: string): WebGLShader => {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('The browser refused to make a shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
};

const uniformsOf = (gl: Gl, handle: WebGLProgram): Record<string, WebGLUniformLocation> => {
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number;
  const entries = Array.from({ length: count }, (_, i) => gl.getActiveUniform(handle, i))
    .filter((info) => info !== null)
    .map((info) => [info.name.replace(/\[0\]$/, ''), gl.getUniformLocation(handle, info.name)] as const)
    .filter((entry): entry is readonly [string, WebGLUniformLocation] => entry[1] !== null);
  return Object.fromEntries(entries);
};

/** Starts all programs at once and only then waits, so the graphics driver can compile side by side. */
export const createPrograms = <K extends string>(
  gl: Gl,
  sources: Readonly<Record<K, readonly [string, string]>>,
): Readonly<Record<K, Program>> => {
  const started = (Object.entries(sources) as [K, readonly [string, string]][]).map(([name, [vs, fs]]) => {
    const handle = gl.createProgram();
    if (!handle) throw new Error('The browser refused to make a graphics program.');
    const shaders = [compile(gl, gl.VERTEX_SHADER, vs), compile(gl, gl.FRAGMENT_SHADER, fs)] as const;
    shaders.forEach((s) => gl.attachShader(handle, s));
    gl.linkProgram(handle);
    return { name, handle, shaders };
  });
  const finished = started.map(({ name, handle, shaders }) => {
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const why = [...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(handle)].filter(Boolean);
      throw new Error(`Graphics program "${name}" does not work here: ${why.join(' ')}`);
    }
    shaders.forEach((s) => gl.deleteShader(s));
    return [name, { handle, at: uniformsOf(gl, handle) }] as const;
  });
  return Object.fromEntries(finished) as unknown as Record<K, Program>;
};

/** New pictures are prepared here, away from the places the programs read from. */
const SPARE_UNIT = 15;

export interface TextureOptions {
  readonly mips?: boolean;
  readonly repeat?: boolean;
  /** One channel instead of four. */
  readonly grey?: boolean;
}

const setUp = (gl: Gl, { mips = false, repeat = false }: TextureOptions): void => {
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
};

const begin = (gl: Gl): WebGLTexture => {
  const texture = gl.createTexture();
  if (!texture) throw new Error('The browser refused to make a texture.');
  gl.activeTexture(gl.TEXTURE0 + SPARE_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  return texture;
};

const sharpen = (gl: Gl): void => {
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameteri(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
};

/** RGBA bytes, row by row from the top. */
export const textureFromBytes = (
  gl: Gl, w: number, h: number, bytes: Uint8Array, options: TextureOptions = {},
): WebGLTexture => {
  const texture = begin(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  if (options.mips) gl.generateMipmap(gl.TEXTURE_2D);
  setUp(gl, options);
  return texture;
};

export const textureFromBitmap = (gl: Gl, bitmap: ImageBitmap, options: TextureOptions = {}): WebGLTexture => {
  const texture = begin(gl);
  const [stored, given] = options.grey ? [gl.R8, gl.RED] : [gl.RGBA8, gl.RGBA];
  gl.texImage2D(gl.TEXTURE_2D, 0, stored, given, gl.UNSIGNED_BYTE, bitmap);
  if (options.mips) gl.generateMipmap(gl.TEXTURE_2D);
  setUp(gl, options);
  if (options.mips) sharpen(gl);
  return texture;
};

/** A large picture handed to the graphics card in strips, one per frame, so that nothing stutters. */
export interface SlowUpload {
  readonly texture: WebGLTexture;
  /** Copies the next strip. Returns true when the picture is complete. */
  readonly next: () => boolean;
}

export const slowUpload = (gl: Gl, bitmap: ImageBitmap, stripHeight = 384): SlowUpload => {
  const { width, height } = bitmap;
  const texture = begin(gl);
  const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, width, height);
  setUp(gl, { mips: true });
  sharpen(gl);
  let done = 0;
  const next = (): boolean => {
    gl.activeTexture(gl.TEXTURE0 + SPARE_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (done >= height) {
      gl.generateMipmap(gl.TEXTURE_2D);
      return true;
    }
    const rows = Math.min(stripHeight, height - done);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, done);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, done, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    done += rows;
    return false;
  };
  return { texture, next };
};

export interface Target {
  readonly texture: WebGLTexture;
  readonly buffer: WebGLFramebuffer;
  readonly w: number;
  readonly h: number;
}

/** A picture that can be drawn into. */
export const createTarget = (gl: Gl, w: number, h: number, format: 'RG8' | 'RGBA8', options: TextureOptions = {}): Target => {
  const texture = begin(gl);
  const levels = options.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  gl.texStorage2D(gl.TEXTURE_2D, levels, gl[format], w, h);
  setUp(gl, options);
  const buffer = gl.createFramebuffer();
  if (!buffer) throw new Error('The browser refused to make a drawing buffer.');
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { texture, buffer, w, h };
};

export const deleteTarget = (gl: Gl, target: Target): void => {
  gl.deleteFramebuffer(target.buffer);
  gl.deleteTexture(target.texture);
};
