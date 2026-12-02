// Física do buraco negro de Schwarzschild (sem rotação).
// Unidades geométricas: o raio de Schwarzschild vale 1 (rs = 2GM/c² = 1).
//
// Raios de luz são integrados com a equação do "potencial efetivo" para geodésicas nulas:
//     d²x/dλ² = -(3/2) · h² · x / r⁵      com  h = |x × v| constante
// Ela reproduz exatamente a equação da órbita da luz em Schwarzschild:  u'' + u = (3/2) u²  (u = 1/r).
// O mesmo integrador roda no shader (GPU); aqui ele é validado contra resultados analíticos.

export const G = 6.674e-11;
export const C = 299_792_458;
export const SOLAR_MASS = 1.989e30;

export const PHOTON_SPHERE = 1.5; // órbita circular instável da luz
export const ISCO = 3; // órbita circular estável mais interna (borda interna do disco)
export const CRITICAL_IMPACT = (3 * Math.sqrt(3)) / 2; // ≈ 2,598: abaixo disso a luz é capturada

/** Raio de Schwarzschild em metros para uma massa em kg. */
export function schwarzschildRadius(massKg) {
  return (2 * G * massKg) / (C * C);
}

/** Velocidade orbital circular (fração de c) medida por um observador estático em r. */
export function orbitalVelocity(r) {
  if (r <= 1.5) return 1;
  return Math.sqrt(1 / (2 * (r - 1)));
}

/** Fator Doppler relativístico D = 1 / (γ (1 − β cos θ)). */
export function dopplerFactor(beta, cosTheta) {
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  return 1 / (gamma * (1 - beta * cosTheta));
}

/** Desvio para o vermelho gravitacional de quem emite em r e é visto do infinito. */
export function gravitationalShift(r) {
  return Math.sqrt(Math.max(0, 1 - 1 / r));
}

/**
 * Perfil de temperatura de um disco fino (Shakura–Sunyaev), normalizado para pico = 1.
 * x = r / r_interno.
 */
export const DISK_PEAK_RAW = 0.48810;
export function diskTemperature(x) {
  if (x <= 1) return 0;
  return (x ** -0.75 * (1 - x ** -0.5) ** 0.25) / DISK_PEAK_RAW;
}

/** Cor aproximada de um corpo negro (aproximação de Tanner Helland), RGB em 0..1. Igual à do shader. */
export function blackbodyRGB(kelvin) {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * (t - 60) ** -0.1332047592;
    g = 288.1221695283 * (t - 60) ** -0.0755148492;
    b = 255;
  }
  const clamp = (v) => Math.min(1, Math.max(0, v / 255));
  return [clamp(r), clamp(g), clamp(b)];
}

// ---------- Vetores ----------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Passo de tamanho adaptativo: pequeno perto do horizonte, grande longe. Igual ao do shader. */
export function stepSize(r, quality = 1) {
  return Math.min(2.5, Math.max(0.015, 0.06 * r * r ** 0.25)) / quality;
}

/**
 * Integra um raio de luz (Verlet com velocidade, passo adaptativo).
 * Retorna se foi capturado, a direção final e o ângulo de deflexão.
 */
export function traceRay(pos, dir, { maxSteps = 20000, escapeRadius = 400, quality = 1, gravity = 1 } = {}) {
  let p = pos.slice();
  let v = scale(dir, 1 / len(dir));
  const h2 = dot(cross(p, v), cross(p, v));
  const accel = (x) => scale(x, (-1.5 * h2 * gravity) / len(x) ** 5);
  let a = accel(p);
  let minR = len(p);

  for (let i = 0; i < maxSteps; i++) {
    const r = len(p);
    const dt = stepSize(r, quality);
    const np = add(add(p, scale(v, dt)), scale(a, 0.5 * dt * dt));
    const na = accel(np);
    v = add(v, scale(add(a, na), 0.5 * dt));
    p = np;
    a = na;
    const nr = len(p);
    minR = Math.min(minR, nr);
    if (nr < 1) return { captured: true, steps: i + 1, minR };
    if (nr > escapeRadius && dot(p, v) > 0) {
      const out = scale(v, 1 / len(v));
      const deflection = Math.acos(Math.min(1, Math.max(-1, dot(out, scale(dir, 1 / len(dir))))));
      return { captured: false, direction: out, deflection, steps: i + 1, minR };
    }
  }
  return { captured: false, direction: scale(v, 1 / len(v)), deflection: NaN, steps: maxSteps, minR };
}

/** Raio vindo de muito longe com parâmetro de impacto b (passando "de lado" pelo buraco). */
export function rayWithImpact(b, distance = 400) {
  return traceRay([-distance, b, 0], [1, 0, 0], { escapeRadius: distance + 1 });
}

/** Deflexão prevista (aproximação de campo fraco, até 2ª ordem): 2/b + (15π/16)/b² em unidades de rs. */
export function weakFieldDeflection(b) {
  return 2 / b + ((15 * Math.PI) / 16) / (b * b);
}
