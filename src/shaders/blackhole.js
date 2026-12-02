// Shader principal: traça um raio de luz por pixel através do espaço-tempo curvo.
export const blackholeFrag = /* glsl */ `#version 300 es
precision highp float;

uniform vec2  uRes;
uniform vec3  uCamPos;
uniform mat3  uCamRot;
uniform float uFov;
uniform float uTime;
uniform float uGravity;      // 1 = relatividade geral, 0 = luz em linha reta (comparação)
uniform float uDiskIn;       // borda interna do disco (ISCO = 3 rs)
uniform float uDiskOut;
uniform float uDiskTemp;     // temperatura de pico em Kelvin
uniform float uDiskBright;
uniform float uDoppler;      // 0..1: quanto do desvio de frequência aplicar
uniform float uBeaming;      // 0..1: quanto da intensificação relativística aplicar
uniform float uStars;
uniform float uQuality;      // multiplica o tamanho do passo
uniform int   uMaxSteps;
uniform float uShowDisk;

out vec4 fragColor;

// ---------- Ruído ----------
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}

// ---------- Corpo negro (Tanner Helland) — igual a physics.js ----------
vec3 blackbody(float kelvin) {
  float t = clamp(kelvin, 1000.0, 40000.0) / 100.0;
  vec3 c;
  if (t <= 66.0) {
    c.r = 255.0;
    c.g = 99.4708025861 * log(t) - 161.1195681661;
    c.b = t <= 19.0 ? 0.0 : 138.5177312231 * log(t - 10.0) - 305.0447927307;
  } else {
    c.r = 329.698727446 * pow(t - 60.0, -0.1332047592);
    c.g = 288.1221695283 * pow(t - 60.0, -0.0755148492);
    c.b = 255.0;
  }
  return clamp(c / 255.0, 0.0, 1.0);
}

// ---------- Céu de fundo (estrelas + via láctea) ----------
vec3 starLayer(vec3 d, float scale, float density) {
  vec3 p = d * scale;
  vec3 cell = floor(p);
  vec3 col = vec3(0);
  for (int k = 0; k < 2; k++) {
    vec3 c = cell + float(k) * vec3(0.5);
    vec3 h = hash33(c);
    if (h.x > density) continue;
    vec3 center = c + 0.15 + 0.7 * hash33(c + 7.0);
    float dist = length(p - center);
    float size = 0.03 + 0.05 * h.y;
    float glow = exp(-dist * dist / (size * size)) + 0.04 * exp(-dist * 6.0);
    float temp = mix(3200.0, 14000.0, h.z * h.z);
    col += blackbody(temp) * glow * (0.5 + 2.5 * pow(h.y, 6.0));
  }
  return col;
}

vec3 sky(vec3 d) {
  vec3 col = starLayer(d, 90.0, 0.25) + 0.6 * starLayer(d, 220.0, 0.35);
  // faixa da galáxia
  vec3 n = normalize(vec3(0.35, 1.0, 0.25));
  float band = exp(-pow(dot(d, n) * 3.2, 2.0));
  float neb = fbm(d * 3.5 + vec3(0, 0, 3)) ;
  float dust = fbm(d * 9.0 + 11.0);
  vec3 nebula = mix(vec3(0.10, 0.05, 0.22), vec3(0.35, 0.22, 0.45), neb) * band * (0.25 + 0.75 * neb);
  nebula *= smoothstep(0.25, 0.75, dust + 0.2);
  col += nebula * 0.22 + band * 0.012 * vec3(0.8, 0.85, 1.0);
  // algumas nuvens fora da faixa
  col += vec3(0.05, 0.08, 0.16) * pow(fbm(d * 2.0 + 40.0), 3.0) * 0.25;
  return col * uStars;
}

// ---------- Disco de acreção ----------
vec4 disk(vec3 p, vec3 rayDir) {
  float r = length(p.xz);
  if (r < uDiskIn || r > uDiskOut) return vec4(0);

  // Rotação kepleriana: partes internas giram mais rápido (cisalhamento)
  float omega = 1.6 * pow(r, -1.5);
  float ang = atan(p.z, p.x) + uTime * omega;
  vec3 q = vec3(cos(ang) * r, sin(ang) * r, r * 0.5);
  float turb = fbm(q * 1.1);
  float streak = fbm(vec3(r * 5.0, cos(ang) * 1.5, sin(ang) * 1.5));
  float density = clamp(0.25 + 1.1 * turb * turb + 0.45 * streak, 0.0, 1.4);

  // Bordas suaves
  float edge = smoothstep(uDiskIn, uDiskIn * 1.08, r) * (1.0 - smoothstep(uDiskOut * 0.6, uDiskOut, r));

  // Temperatura (Shakura–Sunyaev, normalizada)
  float x = r / uDiskIn;
  float profile = pow(x, -0.75) * pow(max(0.0, 1.0 - pow(x, -0.5)), 0.25) / 0.4881;

  // Efeito Doppler relativístico + desvio gravitacional
  float beta = sqrt(1.0 / (2.0 * (r - 1.0)));
  vec3 vel = normalize(vec3(-p.z, 0.0, p.x));
  float cosT = dot(vel, -normalize(rayDir));
  float gamma = inversesqrt(1.0 - beta * beta);
  float D = 1.0 / (gamma * (1.0 - beta * cosT));
  float g = sqrt(1.0 - 1.0 / r);
  float shift = mix(1.0, D * g, uDoppler);
  float boost = mix(1.0, pow(D * g, 3.5), uBeaming);

  float temp = uDiskTemp * profile * shift;
  vec3 col = blackbody(temp) * pow(profile, 2.2) * boost * density * uDiskBright * 1.4;
  float alpha = clamp(edge * density * 0.95, 0.0, 1.0);
  return vec4(col * edge, alpha);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 dir = normalize(uCamRot * vec3(uv * tan(uFov * 0.5) * 2.0, -1.0));
  vec3 pos = uCamPos;

  vec3 h = cross(pos, dir);
  float h2 = dot(h, h);
  vec3 col = vec3(0);
  float alpha = 0.0;
  bool captured = false;
  float far = max(length(uCamPos) * 1.5, uDiskOut * 2.5);

  vec3 acc = -1.5 * h2 * pos / pow(length(pos), 5.0) * uGravity;

  for (int i = 0; i < 1000; i++) {
    if (i >= uMaxSteps) break;
    float r = length(pos);
    float dt = clamp(0.06 * r * pow(r, 0.25), 0.015, 2.5) / uQuality;

    // Velocity Verlet
    vec3 npos = pos + dir * dt + 0.5 * acc * dt * dt;
    vec3 nacc = -1.5 * h2 * npos / pow(length(npos), 5.0) * uGravity;
    dir += 0.5 * (acc + nacc) * dt;

    // Cruzou o plano do disco?
    if (uShowDisk > 0.5 && pos.y * npos.y < 0.0) {
      float t = pos.y / (pos.y - npos.y);
      vec4 d = disk(mix(pos, npos, t), dir);
      col += (1.0 - alpha) * d.rgb * d.a;
      alpha += (1.0 - alpha) * d.a;
    }

    pos = npos;
    acc = nacc;

    if (dot(pos, pos) < 1.0) { captured = true; break; }
    if (alpha > 0.995) break;
    if (dot(pos, pos) > far * far && dot(pos, dir) > 0.0) break;
  }

  if (!captured) col += (1.0 - alpha) * sky(normalize(dir));
  fragColor = vec4(col, 1.0);
}
`;
