import {
  BLOOM_BLUR_FRAG_SHADER,
  BLOOM_EXTRACT_FRAG_SHADER,
  BODY_FRAG_SHADER,
  BODY_VERT_SHADER,
  COMPOSITE_FRAG_SHADER,
  FULLSCREEN_VERT_SHADER,
  PARTICLE_FRAG_SHADER,
  PARTICLE_VERT_SHADER,
  SHOCKWAVE_FRAG_SHADER,
  SHOCKWAVE_VERT_SHADER,
  STARFIELD_FRAG_SHADER,
} from './shaders';
import { BodyType, CRUST_BINS, CameraState, MAX_CRATERS, SimulationState } from './types';

const BODY_INSTANCE_FLOATS = 29;
const PARTICLE_INSTANCE_FLOATS = 13;
const SHOCKWAVE_INSTANCE_FLOATS = 9;
const MAX_BODY_INSTANCES = 256;
const MAX_PARTICLE_INSTANCES = 2048;
const MAX_SHOCKWAVE_INSTANCES = 128;
const NOISE_TEX_SIZE = 256;
const CRATER_TEX_WIDTH = MAX_CRATERS * 2;

interface RenderTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

function buildSeamlessNoiseRGBA(): Uint8Array {
  const size = NOISE_TEX_SIZE;
  const base = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      h = h ^ (h >>> 16);
      base[y * size + x] = (h >>> 0) / 4294967295;
    }
  }

  const sampleBilinear = (fx: number, fy: number): number => {
    const x0 = ((Math.floor(fx) % size) + size) % size;
    const y0 = ((Math.floor(fy) % size) + size) % size;
    const x1 = (x0 + 1) % size;
    const y1 = (y0 + 1) % size;
    const tx = fx - Math.floor(fx);
    const ty = fy - Math.floor(fy);
    const ux = tx * tx * (3 - 2 * tx);
    const uy = ty * ty * (3 - 2 * ty);
    const a = base[y0 * size + x0];
    const b = base[y0 * size + x1];
    const c = base[y1 * size + x0];
    const d = base[y1 * size + x1];
    return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
  };

  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const rVal = base[y * size + x];
      const gx = (x + 37) & 255;
      const gy = (y + 17) & 255;
      const gVal = base[gy * size + gx];

      const nx = x / size;
      const ny = y / size;
      const bVal =
        0.54 * sampleBilinear(nx * 8, ny * 8) +
        0.28 * sampleBilinear(nx * 16 + 11.3, ny * 16 + 5.7) +
        0.18 * sampleBilinear(nx * 32 + 23.1, ny * 32 + 19.4);
      const aVal =
        0.62 * sampleBilinear(nx * 12 + 73.1, ny * 12 + 131.7) +
        0.38 * sampleBilinear(nx * 24 + 41.9, ny * 24 + 89.3);

      out[idx + 0] = Math.round(rVal * 255);
      out[idx + 1] = Math.round(gVal * 255);
      out[idx + 2] = Math.round(bVal * 255);
      out[idx + 3] = Math.round(aVal * 255);
    }
  }
  return out;
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(`Shader compilation failed:\n${log}`);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Failed to create WebGL program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) ?? 'Unknown program link error';
    gl.deleteProgram(prog);
    throw new Error(`Program link failed:\n${log}`);
  }
  return prog;
}

function createRenderTarget(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  useHalfFloat: boolean
): RenderTarget {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    useHalfFloat ? gl.RGBA16F : gl.RGBA8,
    w,
    h,
    0,
    gl.RGBA,
    useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    null
  );

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, w, h };
}

function destroyRenderTarget(gl: WebGL2RenderingContext, rt: RenderTarget | null) {
  if (!rt) return;
  gl.deleteFramebuffer(rt.fbo);
  gl.deleteTexture(rt.tex);
}

export class PlanetaryWebGLRenderer {
  private gl: WebGL2RenderingContext;
  private quadVbo: WebGLBuffer;
  private isHdrFloat = false;

  private sceneRt: RenderTarget | null = null;
  private bloomHalfA: RenderTarget | null = null;
  private bloomHalfB: RenderTarget | null = null;
  private bloomQuarterA: RenderTarget | null = null;
  private bloomQuarterB: RenderTarget | null = null;
  private bloomEighthA: RenderTarget | null = null;
  private bloomEighthB: RenderTarget | null = null;

  private starProgram: WebGLProgram;
  private starVao: WebGLVertexArrayObject;
  private starUniforms: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    noiseTex: WebGLUniformLocation | null;
    lenses: WebGLUniformLocation | null;
    lensCount: WebGLUniformLocation | null;
    quality: WebGLUniformLocation | null;
  };
  private lensArray = new Float32Array(16);

  private bodyProgram: WebGLProgram;
  private bodyVao: WebGLVertexArrayObject;
  private bodyInstanceVbo: WebGLBuffer;
  private bodyData = new Float32Array(MAX_BODY_INSTANCES * BODY_INSTANCE_FLOATS);
  private crustTex: WebGLTexture;
  private craterTex: WebGLTexture;
  private noiseTex: WebGLTexture;
  private crustBytes = new Uint8Array(MAX_BODY_INSTANCES * CRUST_BINS * 4);
  private craterBytes = new Uint8Array(MAX_BODY_INSTANCES * CRATER_TEX_WIDTH * 4);
  private bodyUniforms: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    starPos: WebGLUniformLocation | null;
    crustTex: WebGLUniformLocation | null;
    craterTex: WebGLUniformLocation | null;
    noiseTex: WebGLUniformLocation | null;
    toneMap: WebGLUniformLocation | null;
    quality: WebGLUniformLocation | null;
  };

  private partProgram: WebGLProgram;
  private partVao: WebGLVertexArrayObject;
  private partInstanceVbo: WebGLBuffer;
  private partData = new Float32Array(MAX_PARTICLE_INSTANCES * PARTICLE_INSTANCE_FLOATS);
  private partUniforms: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
    starPos: WebGLUniformLocation | null;
    noiseTex: WebGLUniformLocation | null;
    toneMap: WebGLUniformLocation | null;
  };

  private shockProgram: WebGLProgram;
  private shockVao: WebGLVertexArrayObject;
  private shockInstanceVbo: WebGLBuffer;
  private shockData = new Float32Array(MAX_SHOCKWAVE_INSTANCES * SHOCKWAVE_INSTANCE_FLOATS);
  private shockUniforms: {
    res: WebGLUniformLocation | null;
    cam: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
    noiseTex: WebGLUniformLocation | null;
    toneMap: WebGLUniformLocation | null;
  };

  private extractProgram: WebGLProgram;
  private extractUniforms: {
    sceneTex: WebGLUniformLocation | null;
    threshold: WebGLUniformLocation | null;
  };

  private blurProgram: WebGLProgram;
  private blurUniforms: {
    tex: WebGLUniformLocation | null;
    texelSize: WebGLUniformLocation | null;
    offset: WebGLUniformLocation | null;
  };

  private compositeProgram: WebGLProgram;
  private compositeUniforms: {
    sceneTex: WebGLUniformLocation | null;
    bloom1: WebGLUniformLocation | null;
    bloom2: WebGLUniformLocation | null;
    bloomStrength: WebGLUniformLocation | null;
    texelSize: WebGLUniformLocation | null;
    sharpen: WebGLUniformLocation | null;
  };

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser.');
    }
    this.gl = gl;

    // Probe HDR RGBA16F render target support
    const extFloat =
      gl.getExtension('EXT_color_buffer_float') ||
      gl.getExtension('EXT_color_buffer_half_float');
    if (extFloat) {
      const testRt = createRenderTarget(gl, 8, 8, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, testRt.fbo);
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      destroyRenderTarget(gl, testRt);
      this.isHdrFloat = status === gl.FRAMEBUFFER_COMPLETE;
    }

    const quadVerts = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const quadVbo = gl.createBuffer();
    if (!quadVbo) throw new Error('Failed to create quad VBO');
    this.quadVbo = quadVbo;
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);

    // 1. Starfield program
    this.starProgram = createProgram(gl, FULLSCREEN_VERT_SHADER, STARFIELD_FRAG_SHADER);
    this.starVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.starVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.starUniforms = {
      res: gl.getUniformLocation(this.starProgram, 'uResolution'),
      cam: gl.getUniformLocation(this.starProgram, 'uCameraPos'),
      zoom: gl.getUniformLocation(this.starProgram, 'uZoom'),
      time: gl.getUniformLocation(this.starProgram, 'uTime'),
      noiseTex: gl.getUniformLocation(this.starProgram, 'uNoiseTex'),
      lenses: gl.getUniformLocation(this.starProgram, 'uLenses'),
      lensCount: gl.getUniformLocation(this.starProgram, 'uLensCount'),
      quality: gl.getUniformLocation(this.starProgram, 'uQuality'),
    };

    // 2. Instanced Bodies program
    this.bodyProgram = createProgram(gl, BODY_VERT_SHADER, BODY_FRAG_SHADER);
    this.bodyVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.bodyVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.bodyInstanceVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bodyInstanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.bodyData.byteLength, gl.DYNAMIC_DRAW);

    const stride = BODY_INSTANCE_FLOATS * 4;
    const addInstAttrib = (loc: number, size: number, floatOffset: number) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, floatOffset * 4);
      gl.vertexAttribDivisor(loc, 1);
    };
    addInstAttrib(1, 2, 0);
    addInstAttrib(2, 1, 2);
    addInstAttrib(3, 1, 3);
    addInstAttrib(4, 1, 4);
    addInstAttrib(5, 1, 5);
    addInstAttrib(6, 1, 6);
    addInstAttrib(7, 4, 7);
    addInstAttrib(8, 4, 11);
    addInstAttrib(9, 2, 15);
    addInstAttrib(10, 4, 17);
    addInstAttrib(11, 4, 21);
    addInstAttrib(12, 4, 25);

    this.crustTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.crustTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      CRUST_BINS,
      MAX_BODY_INSTANCES,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );

    this.craterTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.craterTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      CRATER_TEX_WIDTH,
      MAX_BODY_INSTANCES,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );

    this.noiseTex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      NOISE_TEX_SIZE,
      NOISE_TEX_SIZE,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      buildSeamlessNoiseRGBA()
    );

    this.bodyUniforms = {
      res: gl.getUniformLocation(this.bodyProgram, 'uResolution'),
      cam: gl.getUniformLocation(this.bodyProgram, 'uCameraPos'),
      zoom: gl.getUniformLocation(this.bodyProgram, 'uZoom'),
      time: gl.getUniformLocation(this.bodyProgram, 'uTime'),
      starPos: gl.getUniformLocation(this.bodyProgram, 'uStarPos'),
      crustTex: gl.getUniformLocation(this.bodyProgram, 'uCrustTex'),
      craterTex: gl.getUniformLocation(this.bodyProgram, 'uCraterTex'),
      noiseTex: gl.getUniformLocation(this.bodyProgram, 'uNoiseTex'),
      toneMap: gl.getUniformLocation(this.bodyProgram, 'uToneMapInShader'),
      quality: gl.getUniformLocation(this.bodyProgram, 'uQuality'),
    };

    // 3. Instanced Particles program
    this.partProgram = createProgram(gl, PARTICLE_VERT_SHADER, PARTICLE_FRAG_SHADER);
    this.partVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.partInstanceVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.partData.byteLength, gl.DYNAMIC_DRAW);

    const pStride = PARTICLE_INSTANCE_FLOATS * 4;
    const addPartAttrib = (loc: number, size: number, floatOffset: number) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, pStride, floatOffset * 4);
      gl.vertexAttribDivisor(loc, 1);
    };
    addPartAttrib(1, 2, 0);
    addPartAttrib(2, 1, 2);
    addPartAttrib(3, 1, 3);
    addPartAttrib(4, 1, 4);
    addPartAttrib(5, 1, 5);
    addPartAttrib(6, 1, 6);
    addPartAttrib(7, 1, 7);
    addPartAttrib(8, 3, 8);
    addPartAttrib(9, 1, 11);
    addPartAttrib(10, 1, 12);

    this.partUniforms = {
      res: gl.getUniformLocation(this.partProgram, 'uResolution'),
      cam: gl.getUniformLocation(this.partProgram, 'uCameraPos'),
      zoom: gl.getUniformLocation(this.partProgram, 'uZoom'),
      starPos: gl.getUniformLocation(this.partProgram, 'uStarPos'),
      noiseTex: gl.getUniformLocation(this.partProgram, 'uNoiseTex'),
      toneMap: gl.getUniformLocation(this.partProgram, 'uToneMapInShader'),
    };

    // 4. Instanced Shockwave Rings program
    this.shockProgram = createProgram(gl, SHOCKWAVE_VERT_SHADER, SHOCKWAVE_FRAG_SHADER);
    this.shockVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.shockVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.shockInstanceVbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shockInstanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.shockData.byteLength, gl.DYNAMIC_DRAW);

    const sStride = SHOCKWAVE_INSTANCE_FLOATS * 4;
    const addShockAttrib = (loc: number, size: number, floatOffset: number) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, sStride, floatOffset * 4);
      gl.vertexAttribDivisor(loc, 1);
    };
    addShockAttrib(1, 2, 0); // iCenterWorld
    addShockAttrib(2, 1, 2); // iRadiusWorld
    addShockAttrib(3, 1, 3); // iProgress
    addShockAttrib(4, 1, 4); // iIntensity
    addShockAttrib(5, 3, 5); // iColor
    addShockAttrib(6, 1, 8); // iKind

    this.shockUniforms = {
      res: gl.getUniformLocation(this.shockProgram, 'uResolution'),
      cam: gl.getUniformLocation(this.shockProgram, 'uCameraPos'),
      zoom: gl.getUniformLocation(this.shockProgram, 'uZoom'),
      noiseTex: gl.getUniformLocation(this.shockProgram, 'uNoiseTex'),
      toneMap: gl.getUniformLocation(this.shockProgram, 'uToneMapInShader'),
    };

    // 5. Post-process HDR Bloom programs
    this.extractProgram = createProgram(gl, FULLSCREEN_VERT_SHADER, BLOOM_EXTRACT_FRAG_SHADER);
    this.extractUniforms = {
      sceneTex: gl.getUniformLocation(this.extractProgram, 'uSceneTex'),
      threshold: gl.getUniformLocation(this.extractProgram, 'uThreshold'),
    };

    this.blurProgram = createProgram(gl, FULLSCREEN_VERT_SHADER, BLOOM_BLUR_FRAG_SHADER);
    this.blurUniforms = {
      tex: gl.getUniformLocation(this.blurProgram, 'uTex'),
      texelSize: gl.getUniformLocation(this.blurProgram, 'uTexelSize'),
      offset: gl.getUniformLocation(this.blurProgram, 'uOffset'),
    };

    this.compositeProgram = createProgram(gl, FULLSCREEN_VERT_SHADER, COMPOSITE_FRAG_SHADER);
    this.compositeUniforms = {
      sceneTex: gl.getUniformLocation(this.compositeProgram, 'uSceneTex'),
      bloom1: gl.getUniformLocation(this.compositeProgram, 'uBloomTex1'),
      bloom2: gl.getUniformLocation(this.compositeProgram, 'uBloomTex2'),
      bloomStrength: gl.getUniformLocation(this.compositeProgram, 'uBloomStrength'),
      texelSize: gl.getUniformLocation(this.compositeProgram, 'uTexelSize'),
      sharpen: gl.getUniformLocation(this.compositeProgram, 'uSharpen'),
    };

    gl.bindVertexArray(null);
  }

  private ensureRenderTargets(w: number, h: number) {
    const gl = this.gl;
    if (this.sceneRt && this.sceneRt.w === w && this.sceneRt.h === h) return;

    destroyRenderTarget(gl, this.sceneRt);
    destroyRenderTarget(gl, this.bloomHalfA);
    destroyRenderTarget(gl, this.bloomHalfB);
    destroyRenderTarget(gl, this.bloomQuarterA);
    destroyRenderTarget(gl, this.bloomQuarterB);
    destroyRenderTarget(gl, this.bloomEighthA);
    destroyRenderTarget(gl, this.bloomEighthB);

    const hw = Math.max(2, Math.floor(w * 0.5));
    const hh = Math.max(2, Math.floor(h * 0.5));
    const qw = Math.max(2, Math.floor(w * 0.25));
    const qh = Math.max(2, Math.floor(h * 0.25));
    const ew = Math.max(2, Math.floor(w * 0.125));
    const eh = Math.max(2, Math.floor(h * 0.125));

    this.sceneRt = createRenderTarget(gl, w, h, this.isHdrFloat);
    this.bloomHalfA = createRenderTarget(gl, hw, hh, this.isHdrFloat);
    this.bloomHalfB = createRenderTarget(gl, hw, hh, this.isHdrFloat);
    this.bloomQuarterA = createRenderTarget(gl, qw, qh, this.isHdrFloat);
    this.bloomQuarterB = createRenderTarget(gl, qw, qh, this.isHdrFloat);
    this.bloomEighthA = createRenderTarget(gl, ew, eh, this.isHdrFloat);
    this.bloomEighthB = createRenderTarget(gl, ew, eh, this.isHdrFloat);
  }

  public resize(cssWidth: number, cssHeight: number, dpr: number) {
    const w = Math.max(1, Math.floor(cssWidth * dpr));
    const h = Math.max(1, Math.floor(cssHeight * dpr));
    if (this.gl.canvas.width !== w || this.gl.canvas.height !== h) {
      this.gl.canvas.width = w;
      this.gl.canvas.height = h;
    }
    this.ensureRenderTargets(w, h);
  }

  public render(
    state: SimulationState,
    camera: CameraState,
    cssWidth: number,
    cssHeight: number,
    wallTimeSec: number,
    bloomEnabled = true
  ) {
    const gl = this.gl;
    const fbW = gl.canvas.width;
    const fbH = gl.canvas.height;
    this.ensureRenderTargets(fbW, fbH);

    // Render scene into offscreen HDR FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneRt!.fbo);
    gl.viewport(0, 0, fbW, fbH);
    gl.disable(gl.DEPTH_TEST);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.noiseTex);

    // Collect top 4 gravitational lenses (BlackHole, WhiteHole, NeutronStar)
    let lensCount = 0;
    for (let i = 0; i < state.bodies.length && lensCount < 4; i++) {
      const b = state.bodies[i];
      if (
        b.type === BodyType.BlackHole ||
        b.type === BodyType.WhiteHole ||
        b.type === BodyType.NeutronStar
      ) {
        const o = lensCount * 4;
        this.lensArray[o + 0] = b.x;
        this.lensArray[o + 1] = b.y;
        this.lensArray[o + 2] = b.radius;
        this.lensArray[o + 3] =
          b.type === BodyType.BlackHole ? 1.35 : b.type === BodyType.WhiteHole ? -1.15 : 0.45;
        lensCount++;
      }
    }

    const isHigh = state.quality === 'high';

    // 1. Starfield & Gravitational Lensing Backdrop Pass
    gl.disable(gl.BLEND);
    gl.useProgram(this.starProgram);
    gl.bindVertexArray(this.starVao);
    gl.uniform2f(this.starUniforms.res, cssWidth, cssHeight);
    gl.uniform2f(this.starUniforms.cam, camera.x, camera.y);
    gl.uniform1f(this.starUniforms.zoom, camera.zoom);
    gl.uniform1f(this.starUniforms.time, wallTimeSec);
    gl.uniform1i(this.starUniforms.noiseTex, 1);
    gl.uniform1i(this.starUniforms.lensCount, lensCount);
    gl.uniform1f(this.starUniforms.quality, isHigh ? 1.0 : 0.0);
    if (lensCount > 0) {
      gl.uniform4fv(this.starUniforms.lenses, this.lensArray);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const halfW = (cssWidth * 0.5) / Math.max(0.01, camera.zoom);
    const halfH = (cssHeight * 0.5) / Math.max(0.01, camera.zoom);
    const viewMinX = camera.x - halfW;
    const viewMaxX = camera.x + halfW;
    const viewMinY = camera.y - halfH;
    const viewMaxY = camera.y + halfH;

    // 2. Instanced Planetary Bodies Pass (frustum culled)
    let visibleBodies = 0;
    for (let i = 0; i < state.bodies.length && visibleBodies < MAX_BODY_INSTANCES; i++) {
      const b = state.bodies[i];
      const padMargin =
        b.radius *
        (b.type === 5 || (b.type >= 12 && b.type <= 14)
          ? 3.50
          : b.type === 6 || b.type === 9 || b.type === 15 || b.type === 16 || b.type === 17
            ? 2.70
            : b.type >= 20
              ? 2.10
              : 1.58);
      if (
        b.x + padMargin < viewMinX ||
        b.x - padMargin > viewMaxX ||
        b.y + padMargin < viewMinY ||
        b.y - padMargin > viewMaxY
      ) {
        continue;
      }

      const rowIdx = visibleBodies++;
      const o = rowIdx * BODY_INSTANCE_FLOATS;
      this.bodyData[o + 0] = b.x;
      this.bodyData[o + 1] = b.y;
      this.bodyData[o + 2] = b.radius;
      this.bodyData[o + 3] = b.rotation;
      this.bodyData[o + 4] = b.seed;
      this.bodyData[o + 5] = b.type;
      this.bodyData[o + 6] = b.heat;
      this.bodyData[o + 7] = b.hotSpotDirX;
      this.bodyData[o + 8] = b.hotSpotDirY;
      this.bodyData[o + 9] = b.hotSpotIntensity;
      this.bodyData[o + 10] = b.hotSpotWidth;
      this.bodyData[o + 11] = b.amp2;
      this.bodyData[o + 12] = b.phase2;
      this.bodyData[o + 13] = b.amp3;
      this.bodyData[o + 14] = b.phase3;
      this.bodyData[o + 15] = b.flatteningAmp;
      this.bodyData[o + 16] = b.flatteningAngle;
      this.bodyData[o + 17] = b.mixType;
      this.bodyData[o + 18] = b.mixAmount;
      this.bodyData[o + 19] = b.mixAngle;
      this.bodyData[o + 20] = b.mixSpread;
      this.bodyData[o + 21] = b.fracture;
      this.bodyData[o + 22] = b.shockAngle;
      this.bodyData[o + 23] = b.shockProgress;
      this.bodyData[o + 24] = b.shockIntensity;
      this.bodyData[o + 25] = b.hotSpotWave;
      this.bodyData[o + 26] = b.hotSpotTargetWidth;
      this.bodyData[o + 27] = rowIdx;
      this.bodyData[o + 28] = b.lifeScore;

      const rowBase = rowIdx * CRUST_BINS * 4;
      for (let k = 0; k < CRUST_BINS; k++) {
        const disp = Math.max(-0.42, Math.min(0.42, b.crustPlastic[k] + b.crustElastic[k]));
        const rByte = Math.max(0, Math.min(255, Math.round(128 + (disp / 0.85) * 255)));
        const gByte = Math.max(0, Math.min(255, Math.round(b.crustScar[k] * 255)));
        const bByte = Math.max(0, Math.min(255, Math.round(Math.min(1, b.crustHeat[k] * 0.5) * 255)));
        const rimVal = Math.max(0, Math.min(1, b.crustPlastic[k] * 4.5 + b.crustScar[k] * 0.35));
        const aByte = Math.round(rimVal * 255);

        const pIdx = rowBase + k * 4;
        this.crustBytes[pIdx + 0] = rByte;
        this.crustBytes[pIdx + 1] = gByte;
        this.crustBytes[pIdx + 2] = bByte;
        this.crustBytes[pIdx + 3] = aByte;
      }

      // Upload up to 8 true 3D crater stamps (2 texels per crater)
      const cRowBase = rowIdx * CRATER_TEX_WIDTH * 4;
      const numCraters = Math.min(MAX_CRATERS, b.craters.length);
      for (let c = 0; c < MAX_CRATERS; c++) {
        const cIdx = cRowBase + c * 8;
        if (c < numCraters) {
          const cr = b.craters[c];
          this.craterBytes[cIdx + 0] = Math.max(0, Math.min(255, Math.round((cr.lx * 0.5 + 0.5) * 255)));
          this.craterBytes[cIdx + 1] = Math.max(0, Math.min(255, Math.round((cr.ly * 0.5 + 0.5) * 255)));
          this.craterBytes[cIdx + 2] = Math.max(0, Math.min(255, Math.round((cr.lz * 0.5 + 0.5) * 255)));
          this.craterBytes[cIdx + 3] = Math.max(1, Math.min(255, Math.round((cr.radius / 0.80) * 255)));

          this.craterBytes[cIdx + 4] = Math.max(0, Math.min(255, Math.round((cr.depth / 0.60) * 255)));
          this.craterBytes[cIdx + 5] = Math.max(0, Math.min(255, Math.round(Math.min(1, cr.heat * 0.5) * 255)));
          this.craterBytes[cIdx + 6] = Math.max(0, Math.min(255, Math.round(Math.min(1, cr.age / 30) * 255)));
          this.craterBytes[cIdx + 7] = 255;
        } else {
          this.craterBytes[cIdx + 3] = 0;
          this.craterBytes[cIdx + 7] = 0;
        }
      }
    }

    if (visibleBodies > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.bodyProgram);
      gl.bindVertexArray(this.bodyVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.crustTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        CRUST_BINS,
        visibleBodies,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        this.crustBytes.subarray(0, visibleBodies * CRUST_BINS * 4)
      );

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.craterTex);
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        CRATER_TEX_WIDTH,
        visibleBodies,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        this.craterBytes.subarray(0, visibleBodies * CRATER_TEX_WIDTH * 4)
      );

      gl.uniform1i(this.bodyUniforms.crustTex, 0);
      gl.uniform1i(this.bodyUniforms.noiseTex, 1);
      gl.uniform1i(this.bodyUniforms.craterTex, 2);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bodyInstanceVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        this.bodyData.subarray(0, visibleBodies * BODY_INSTANCE_FLOATS)
      );

      gl.uniform2f(this.bodyUniforms.res, cssWidth, cssHeight);
      gl.uniform2f(this.bodyUniforms.cam, camera.x, camera.y);
      gl.uniform1f(this.bodyUniforms.zoom, camera.zoom);
      gl.uniform1f(this.bodyUniforms.time, state.simTime + wallTimeSec * 0.2);
      gl.uniform2f(this.bodyUniforms.starPos, state.starPos.x, state.starPos.y);
      gl.uniform1f(this.bodyUniforms.toneMap, 0.0);
      gl.uniform1f(this.bodyUniforms.quality, isHigh ? 1.0 : 0.0);

      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, visibleBodies);
    }

    // 3. Instanced Particles Pass (solid shards, volumetric plumes, velocity-streaked embers)
    let visibleParts = 0;
    const partWorldPad = 32 / Math.max(0.05, camera.zoom);
    for (let i = 0; i < state.particles.length && visibleParts < MAX_PARTICLE_INSTANCES; i++) {
      const p = state.particles[i];
      const pad = Math.max(p.size * 2, partWorldPad);
      if (
        p.x + pad < viewMinX ||
        p.x - pad > viewMaxX ||
        p.y + pad < viewMinY ||
        p.y - pad > viewMaxY
      ) {
        continue;
      }

      const o = visibleParts++ * PARTICLE_INSTANCE_FLOATS;
      const t = p.life / p.maxLife;
      const alpha =
        p.kind > 1.5
          ? Math.min(1, (1 - t) * 2.2)
          : p.kind > 0.5
            ? Math.sin(Math.min(1, t * 4) * Math.PI * 0.5) * (1 - t) * 0.85
            : (1 - t) * 0.90;
      this.partData[o + 0] = p.x;
      this.partData[o + 1] = p.y;
      this.partData[o + 2] = p.kind === 1 ? p.size * (0.65 + t * 1.45) : p.size;
      this.partData[o + 3] = alpha;
      this.partData[o + 4] = p.heat;
      this.partData[o + 5] = p.kind;
      this.partData[o + 6] = p.colorMode;
      this.partData[o + 7] = p.kind === 0 ? Math.atan2(p.vy, p.vx) : p.rot;
      this.partData[o + 8] = p.r;
      this.partData[o + 9] = p.g;
      this.partData[o + 10] = p.b;
      this.partData[o + 11] =
        p.kind === 0 ? Math.min(5.2, 1.2 + Math.hypot(p.vx, p.vy) * 0.018) : p.aspect;
      this.partData[o + 12] = Math.min(1, t);
    }

    if (visibleParts > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.partProgram);
      gl.bindVertexArray(this.partVao);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstanceVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        this.partData.subarray(0, visibleParts * PARTICLE_INSTANCE_FLOATS)
      );

      gl.uniform2f(this.partUniforms.res, cssWidth, cssHeight);
      gl.uniform2f(this.partUniforms.cam, camera.x, camera.y);
      gl.uniform1f(this.partUniforms.zoom, camera.zoom);
      gl.uniform2f(this.partUniforms.starPos, state.starPos.x, state.starPos.y);
      gl.uniform1i(this.partUniforms.noiseTex, 1);
      gl.uniform1f(this.partUniforms.toneMap, 0.0);

      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, visibleParts);
    }

    // 4. Instanced Additive Shockwave Rings Pass
    let visibleShocks = 0;
    for (let i = 0; i < state.shockwaves.length && visibleShocks < MAX_SHOCKWAVE_INSTANCES; i++) {
      const sw = state.shockwaves[i];
      const pad = sw.radius * 1.2;
      if (
        sw.x + pad < viewMinX ||
        sw.x - pad > viewMaxX ||
        sw.y + pad < viewMinY ||
        sw.y - pad > viewMaxY
      ) {
        continue;
      }
      const o = visibleShocks++ * SHOCKWAVE_INSTANCE_FLOATS;
      this.shockData[o + 0] = sw.x;
      this.shockData[o + 1] = sw.y;
      this.shockData[o + 2] = sw.radius;
      this.shockData[o + 3] = Math.min(1, sw.life / sw.maxLife);
      this.shockData[o + 4] = sw.intensity;
      this.shockData[o + 5] = sw.r;
      this.shockData[o + 6] = sw.g;
      this.shockData[o + 7] = sw.b;
      this.shockData[o + 8] = sw.kind;
    }

    if (visibleShocks > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.shockProgram);
      gl.bindVertexArray(this.shockVao);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.shockInstanceVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        this.shockData.subarray(0, visibleShocks * SHOCKWAVE_INSTANCE_FLOATS)
      );

      gl.uniform2f(this.shockUniforms.res, cssWidth, cssHeight);
      gl.uniform2f(this.shockUniforms.cam, camera.x, camera.y);
      gl.uniform1f(this.shockUniforms.zoom, camera.zoom);
      gl.uniform1i(this.shockUniforms.noiseTex, 1);
      gl.uniform1f(this.shockUniforms.toneMap, 0.0);

      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, visibleShocks);
    }

    // 5. Multi-Mip Kawase HDR Bloom & ACES Filmic Composite Pass
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.starVao);

    if (bloomEnabled) {
      // Extract bright highlights into bloomHalfA
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomHalfA!.fbo);
      gl.viewport(0, 0, this.bloomHalfA!.w, this.bloomHalfA!.h);
      gl.useProgram(this.extractProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneRt!.tex);
      gl.uniform1i(this.extractUniforms.sceneTex, 0);
      gl.uniform1f(
        this.extractUniforms.threshold,
        this.isHdrFloat ? (isHigh ? 0.94 : 0.88) : isHigh ? 0.72 : 0.66
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const runBlur = (src: RenderTarget, dst: RenderTarget, offset: number) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.w, dst.h);
        gl.useProgram(this.blurProgram);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform1i(this.blurUniforms.tex, 0);
        gl.uniform2f(this.blurUniforms.texelSize, 1 / src.w, 1 / src.h);
        gl.uniform1f(this.blurUniforms.offset, offset);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };

      // Blur pyramid: 1/2 -> 1/4 -> 1/8
      runBlur(this.bloomHalfA!, this.bloomHalfB!, 0.5);
      runBlur(this.bloomHalfB!, this.bloomQuarterA!, 0.8);
      runBlur(this.bloomQuarterA!, this.bloomQuarterB!, 1.2);
      runBlur(this.bloomQuarterB!, this.bloomEighthA!, 1.6);
      runBlur(this.bloomEighthA!, this.bloomEighthB!, 2.2);
    }

    // Composite to default screen framebuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, fbW, fbH);
    gl.useProgram(this.compositeProgram);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneRt!.tex);
    gl.uniform1i(this.compositeUniforms.sceneTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomHalfB!.tex);
    gl.uniform1i(this.compositeUniforms.bloom1, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomEighthB!.tex);
    gl.uniform1i(this.compositeUniforms.bloom2, 2);

    gl.uniform1f(
      this.compositeUniforms.bloomStrength,
      bloomEnabled
        ? isHigh
          ? this.isHdrFloat
            ? 0.44
            : 0.34
          : this.isHdrFloat
            ? 0.54
            : 0.40
        : 0.0
    );
    gl.uniform2f(this.compositeUniforms.texelSize, 1 / fbW, 1 / fbH);
    gl.uniform1f(this.compositeUniforms.sharpen, isHigh ? 0.44 : 0.0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindVertexArray(null);
  }

  public dispose() {
    const gl = this.gl;
    destroyRenderTarget(gl, this.sceneRt);
    destroyRenderTarget(gl, this.bloomHalfA);
    destroyRenderTarget(gl, this.bloomHalfB);
    destroyRenderTarget(gl, this.bloomQuarterA);
    destroyRenderTarget(gl, this.bloomQuarterB);
    destroyRenderTarget(gl, this.bloomEighthA);
    destroyRenderTarget(gl, this.bloomEighthB);

    gl.deleteBuffer(this.quadVbo);
    gl.deleteBuffer(this.bodyInstanceVbo);
    gl.deleteBuffer(this.partInstanceVbo);
    gl.deleteBuffer(this.shockInstanceVbo);
    gl.deleteTexture(this.crustTex);
    gl.deleteTexture(this.craterTex);
    gl.deleteTexture(this.noiseTex);
    gl.deleteVertexArray(this.starVao);
    gl.deleteVertexArray(this.bodyVao);
    gl.deleteVertexArray(this.partVao);
    gl.deleteVertexArray(this.shockVao);
    gl.deleteProgram(this.starProgram);
    gl.deleteProgram(this.bodyProgram);
    gl.deleteProgram(this.partProgram);
    gl.deleteProgram(this.shockProgram);
    gl.deleteProgram(this.extractProgram);
    gl.deleteProgram(this.blurProgram);
    gl.deleteProgram(this.compositeProgram);
  }
}
