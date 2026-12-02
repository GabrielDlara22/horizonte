// Pós-processamento: bloom (brilho que "vaza"), tone mapping ACES, vinheta e grão de filme.

export const quadVert = /* glsl */ `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const brightFrag = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uThreshold;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = max(0.0, l - uThreshold) / max(l, 1e-4);
  fragColor = vec4(c * k, 1.0);
}
`;

// Desfoque gaussiano separável de 9 amostras (usando filtragem linear = 5 leituras)
export const blurFrag = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uDir;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 t = uDir / vec2(textureSize(uTex, 0));
  vec3 c = texture(uTex, vUv).rgb * 0.2270270270;
  c += texture(uTex, vUv + t * 1.3846153846).rgb * 0.3162162162;
  c += texture(uTex, vUv - t * 1.3846153846).rgb * 0.3162162162;
  c += texture(uTex, vUv + t * 3.2307692308).rgb * 0.0702702703;
  c += texture(uTex, vUv - t * 3.2307692308).rgb * 0.0702702703;
  fragColor = vec4(c, 1.0);
}
`;

export const copyFrag = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uTex;
in vec2 vUv;
out vec4 fragColor;
void main() { fragColor = texture(uTex, vUv); }
`;

export const compositeFrag = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uBloom3;
uniform float uBloom;
uniform float uExposure;
uniform float uTime;
in vec2 vUv;
out vec4 fragColor;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 c = texture(uScene, vUv).rgb;
  vec3 b = texture(uBloom1, vUv).rgb * 0.6 + texture(uBloom2, vUv).rgb * 0.8 + texture(uBloom3, vUv).rgb * 1.1;
  c += b * uBloom;
  c = aces(c * uExposure);

  // vinheta
  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.55 * dot(q, q) * 1.6;

  // gamma + grão de filme (evita "faixas" no degradê)
  c = pow(c, vec3(1.0 / 2.2));
  float grain = fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  c += (grain - 0.5) / 255.0 * 2.0;
  fragColor = vec4(c, 1.0);
}
`;
