/**
 * GPU-Accelerated WebGL2 GLSL Shader Engines
 * Renders audio-reactive procedural shaders onto an offscreen WebGL2 canvas
 * for compositing into the main 2D/VideoFrame pipeline at any resolution.
 */

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_FRACTAL = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_beat;
uniform vec2 u_res;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = (v_uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  float r = length(uv);
  float t = u_time * 0.45;

  vec2 q = vec2(fbm(uv * 2.2 + t), fbm(uv * 2.2 + vec2(5.2, 1.3) - t * 0.7));
  vec2 w = vec2(fbm(uv * 2.8 + 3.5 * q + u_bass * 0.6), fbm(uv * 2.8 + 3.5 * q - t * 0.5));
  float f = fbm(uv * 2.4 + 2.6 * w);

  float pulse = exp(-r * (2.6 - u_bass * 1.1)) * (0.55 + u_beat * 0.9);
  vec3 col = mix(u_c1, u_c2, clamp(f * 1.4, 0.0, 1.0));
  col = mix(col, u_c3, clamp(length(w) * 0.9 + u_mid * 0.35, 0.0, 1.0));
  col += u_c3 * pulse + vec3(1.0) * (u_high * 0.18 * f);
  col *= 0.45 + f * 1.15;

  outColor = vec4(col, 1.0);
}`;

const FRAG_VORTEX = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_beat;
uniform vec2 u_res;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

void main() {
  vec2 uv = (v_uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  float r = length(uv);
  float a = atan(uv.y, uv.x);

  float tunnel = 0.45 / (r + 0.08) + u_time * (1.1 + u_bass * 0.8);
  float twist = a + sin(tunnel * 0.7 + u_time) * (0.6 + u_mid * 0.9);
  float petals = abs(cos(twist * 6.0 + u_time * 0.8));
  float rings = abs(sin(tunnel * 3.5 - u_beat * 1.8));

  float energy = pow(petals * rings, 0.65) * (1.2 + u_beat * 0.9);
  vec3 col = mix(u_c1 * 0.25, u_c2, clamp(energy, 0.0, 1.0));
  col += u_c3 * pow(energy, 2.2) * (1.0 + u_high * 1.4);
  col *= smoothstep(0.0, 0.16, r + 0.04);

  outColor = vec4(col, 1.0);
}`;

const FRAG_3D_TERRAIN = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_beat;
uniform vec2 u_res;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float terrainH(vec2 p) {
  float n = noise2(p * 0.55) * 1.1 + noise2(p * 1.3) * 0.45;
  float valley = smoothstep(0.3, 2.2, abs(p.x));
  return n * (0.6 + u_bass * 1.3 + u_beat * 0.5) * valley - 0.65;
}

void main() {
  vec2 uv = (v_uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  vec3 ro = vec3(sin(u_time * 0.3) * 0.6, 1.35 + u_bass * 0.25, u_time * 3.2);
  vec3 rd = normalize(vec3(uv.x, uv.y - 0.18, 1.15));

  float t = 0.2;
  float hit = -1.0;
  vec3 pos = ro;
  for (int i = 0; i < 54; i++) {
    pos = ro + rd * t;
    float h = terrainH(pos.xz);
    if (pos.y < h) {
      hit = t;
      break;
    }
    t += max(0.08, (pos.y - h) * 0.45);
    if (t > 24.0) break;
  }

  vec3 col = mix(u_c1 * 0.12, u_c2 * 0.25, clamp(uv.y + 0.5, 0.0, 1.0));
  if (hit > 0.0) {
    vec2 grid = abs(fract(pos.xz * 1.4 - 0.5) - 0.5) / fwidth(pos.xz * 1.4 + 0.001);
    float line = 1.0 - min(min(grid.x, grid.y), 1.0);
    float fog = exp(-hit * 0.11);
    vec3 neon = mix(u_c2, u_c3, clamp(pos.y + 0.6 + u_mid * 0.5, 0.0, 1.0));
    col = mix(col, neon * (0.35 + line * (1.2 + u_beat * 0.9)), fog);
  }
  float sun = exp(-length(uv - vec2(0.0, 0.22)) * (3.5 - u_bass * 1.2));
  col += u_c3 * sun * (0.55 + u_high * 0.6);

  outColor = vec4(col, 1.0);
}`;

const FRAG_3D_MONOLITH = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_bass;
uniform float u_mid;
uniform float u_high;
uniform float u_beat;
uniform vec2 u_res;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

mat2 rot(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

float mapScene(vec3 p) {
  p.xz *= rot(u_time * 0.55);
  p.xy *= rot(u_time * 0.32 + u_mid * 0.5);
  float disp = sin(p.x * 5.0 + u_time * 3.0) * sin(p.y * 5.0) * (0.04 + u_bass * 0.11);
  float crystal = sdOctahedron(p, 0.85 + u_beat * 0.22) + disp;
  float ring = abs(length(vec2(length(p.xz) - (1.45 + u_bass * 0.3), p.y))) - 0.045;
  return min(crystal, ring);
}

void main() {
  vec2 uv = (v_uv - 0.5) * vec2(u_res.x / u_res.y, 1.0);
  vec3 ro = vec3(0.0, 0.0, -3.1);
  vec3 rd = normalize(vec3(uv, 1.35));

  float t = 0.0;
  float glow = 0.0;
  bool hit = false;
  vec3 p = ro;
  for (int i = 0; i < 48; i++) {
    p = ro + rd * t;
    float d = mapScene(p);
    glow += 0.018 / (0.04 + abs(d));
    if (d < 0.004) {
      hit = true;
      break;
    }
    t += d * 0.85;
    if (t > 8.0) break;
  }

  vec3 col = mix(u_c1 * 0.12, u_c2 * 0.2, 1.0 - length(uv));
  if (hit) {
    vec2 e = vec2(0.005, 0.0);
    vec3 n = normalize(vec3(
      mapScene(p + e.xyy) - mapScene(p - e.xyy),
      mapScene(p + e.yxy) - mapScene(p - e.yxy),
      mapScene(p + e.yyx) - mapScene(p - e.yyx)
    ));
    float fresnel = pow(1.0 - max(0.0, dot(n, -rd)), 2.4);
    col = mix(u_c1 * 0.4, u_c3, fresnel) + u_c2 * max(0.0, n.y) * 0.7;
  }
  col += mix(u_c2, u_c3, 0.5) * glow * (0.18 + u_high * 0.25 + u_beat * 0.2);

  outColor = vec4(col, 1.0);
}`;

class ShaderRenderer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 960;
    this.canvas.height = 540;
    this.gl = this.canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    this.programs = {};
    this.ready = false;

    if (this.gl) {
      this.initGL();
    }
  }

  initGL() {
    const gl = this.gl;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    this.programs['shader-fractal'] = this.compileProgram(VERT_SRC, FRAG_FRACTAL);
    this.programs['shader-vortex'] = this.compileProgram(VERT_SRC, FRAG_VORTEX);
    this.programs['shader-3d-terrain'] = this.compileProgram(VERT_SRC, FRAG_3D_TERRAIN);
    this.programs['shader-3d-monolith'] = this.compileProgram(VERT_SRC, FRAG_3D_MONOLITH);
    this.programs['shader-custom'] = this.compileProgram(VERT_SRC, FRAG_FRACTAL);
    this.buf = buf;
    this.ready = Boolean(
      this.programs['shader-fractal'] &&
      this.programs['shader-vortex'] &&
      this.programs['shader-3d-terrain'] &&
      this.programs['shader-3d-monolith']
    );
  }

  setCustomFragmentShader(fragSrc) {
    if (!this.gl) return { ok: false, error: 'WebGL2 not available' };
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, VERT_SRC);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, fragSrc);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(fs) || 'Shader compile error';
      gl.deleteShader(fs);
      return { ok: false, error: err };
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      return { ok: false, error: gl.getProgramInfoLog(prog) || 'Program link error' };
    }
    this.programs['shader-custom'] = prog;
    return { ok: true };
  }

  compileProgram(vSrc, fSrc) {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    return prog;
  }

  compileShader(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('GLSL compile error:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  render(engineId, targetWidth, targetHeight, time, audio, palette) {
    if (!this.ready) return null;
    const prog = this.programs[engineId];
    if (!prog) return null;

    // Render shader at crisp half-res (or up to 1280px) for fast 60fps
    const scale = Math.min(1, 1280 / Math.max(targetWidth, targetHeight));
    const sw = Math.max(320, Math.round(targetWidth * scale));
    const sh = Math.max(320, Math.round(targetHeight * scale));
    if (this.canvas.width !== sw || this.canvas.height !== sh) {
      this.canvas.width = sw;
      this.canvas.height = sh;
    }

    const gl = this.gl;
    gl.viewport(0, 0, sw, sh);
    gl.useProgram(prog);

    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const c1 = hslToRgb01(palette.baseHue, 0.85, 0.55);
    const c2 = hslToRgb01((palette.baseHue + 55) % 360, 0.9, 0.58);
    const c3 = hslToRgb01((palette.baseHue + 185) % 360, 0.95, 0.68);

    gl.uniform1f(gl.getUniformLocation(prog, 'u_time'), time);
    gl.uniform1f(gl.getUniformLocation(prog, 'u_bass'), audio.bass);
    gl.uniform1f(gl.getUniformLocation(prog, 'u_mid'), audio.mid);
    gl.uniform1f(gl.getUniformLocation(prog, 'u_high'), audio.high);
    gl.uniform1f(gl.getUniformLocation(prog, 'u_beat'), audio.beat);
    gl.uniform2f(gl.getUniformLocation(prog, 'u_res'), sw, sh);
    gl.uniform3fv(gl.getUniformLocation(prog, 'u_c1'), c1);
    gl.uniform3fv(gl.getUniformLocation(prog, 'u_c2'), c2);
    gl.uniform3fv(gl.getUniformLocation(prog, 'u_c3'), c3);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}

function hslToRgb01(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}

export const sharedShaderRenderer = new ShaderRenderer();
