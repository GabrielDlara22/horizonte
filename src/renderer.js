// Renderizador WebGL2: cena em HDR -> bloom em 3 níveis -> composição final.
import { blackholeFrag } from './shaders/blackhole.js';
import { quadVert, brightFrag, blurFrag, copyFrag, compositeFrag } from './shaders/post.js';

function compile(gl, type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`Erro ao compilar shader:\n${log}`);
  }
  return s;
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Erro ao ligar programa: ${gl.getProgramInfoLog(p)}`);
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = { loc: gl.getUniformLocation(p, info.name), type: info.type };
  }
  return { p, uniforms };
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Seu navegador não suporta WebGL2.');
    this.gl = gl;
    this.canvas = canvas;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float');

    this.programs = {
      scene: program(gl, quadVert, blackholeFrag),
      bright: program(gl, quadVert, brightFrag),
      blur: program(gl, quadVert, blurFrag),
      copy: program(gl, quadVert, copyFrag),
      composite: program(gl, quadVert, compositeFrag),
    };

    // Um triângulo/retângulo que cobre a tela inteira
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.targets = {};
    this.size = { w: 0, h: 0, scale: 0 };
  }

  makeTarget(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fbo, w, h };
  }

  resize(w, h, scale) {
    if (this.size.w === w && this.size.h === h && this.size.scale === scale) return;
    const gl = this.gl;
    for (const t of Object.values(this.targets)) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); }
    const sw = Math.max(16, Math.round(w * scale)), sh = Math.max(16, Math.round(h * scale));
    const lvl = (d) => [Math.max(8, Math.round(sw / d)), Math.max(8, Math.round(sh / d))];
    this.targets = {
      scene: this.makeTarget(sw, sh),
      b1: this.makeTarget(...lvl(2)), b1t: this.makeTarget(...lvl(2)),
      b2: this.makeTarget(...lvl(4)), b2t: this.makeTarget(...lvl(4)),
      b3: this.makeTarget(...lvl(8)), b3t: this.makeTarget(...lvl(8)),
    };
    this.canvas.width = w;
    this.canvas.height = h;
    this.size = { w, h, scale, sw, sh };
  }

  use(name, values = {}) {
    const gl = this.gl;
    const { p, uniforms } = this.programs[name];
    gl.useProgram(p);
    let unit = 0;
    for (const [key, value] of Object.entries(values)) {
      const u = uniforms[key];
      if (!u) continue;
      switch (u.type) {
        case gl.FLOAT: gl.uniform1f(u.loc, value); break;
        case gl.INT: gl.uniform1i(u.loc, value); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.loc, value); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.loc, value); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.loc, false, value); break;
        case gl.SAMPLER_2D:
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, value.tex);
          gl.uniform1i(u.loc, unit++);
          break;
      }
    }
  }

  draw(target) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : this.size.w, target ? target.h : this.size.h);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  blur(src, tmp, radius = 1) {
    this.use('blur', { uTex: src, uDir: [radius, 0] });
    this.draw(tmp);
    this.use('blur', { uTex: tmp, uDir: [0, radius] });
    this.draw(src);
  }

  render(scene, post) {
    const t = this.targets;
    this.use('scene', { ...scene, uRes: [t.scene.w, t.scene.h] });
    this.draw(t.scene);

    // Bloom em cascata: metade -> um quarto -> um oitavo da resolução
    this.use('bright', { uTex: t.scene, uThreshold: post.threshold });
    this.draw(t.b1);
    this.blur(t.b1, t.b1t);
    this.use('copy', { uTex: t.b1 }); this.draw(t.b2);
    this.blur(t.b2, t.b2t, 1.5);
    this.use('copy', { uTex: t.b2 }); this.draw(t.b3);
    this.blur(t.b3, t.b3t, 2);
    this.blur(t.b3, t.b3t, 2);

    this.use('composite', {
      uScene: t.scene, uBloom1: t.b1, uBloom2: t.b2, uBloom3: t.b3,
      uBloom: post.bloom, uExposure: post.exposure, uTime: scene.uTime,
    });
    this.draw(null);
  }
}
