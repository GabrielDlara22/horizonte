// Câmera orbital suave em volta do buraco negro (funções puras + estado).

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Posição da câmera em coordenadas esféricas (y para cima). */
export function orbitPosition(yaw, pitch, distance) {
  return [
    distance * Math.cos(pitch) * Math.sin(yaw),
    distance * Math.sin(pitch),
    distance * Math.cos(pitch) * Math.cos(yaw),
  ];
}

const normalize = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Matriz 3x3 (coluna-maior, para WebGL) que leva direções da câmera para o mundo.
 * A câmera olha para `target`, com uma leve inclinação (roll) opcional.
 */
export function lookAt(eye, target = [0, 0, 0], roll = 0) {
  const forward = normalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  let right = normalize(cross(forward, [0, 1, 0]));
  let up = cross(right, forward);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll);
    const r2 = right.map((x, i) => c * x + s * up[i]);
    up = up.map((x, i) => -s * right[i] + c * x);
    right = r2;
  }
  // colunas: right, up, -forward  (a câmera olha para -z no espaço da câmera)
  return [...right, ...up, ...forward.map((x) => -x)];
}

/** Aplica a matriz coluna-maior a um vetor. */
export function applyMat3(m, v) {
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  ];
}

export class OrbitCamera {
  constructor({ yaw = 0.6, pitch = 0.12, distance = 26 } = {}) {
    this.target = { yaw, pitch, distance };
    this.current = { yaw, pitch, distance };
    this.roll = 0;
    this.minDistance = 4;
    this.maxDistance = 80;
  }

  rotate(dYaw, dPitch) {
    this.target.yaw += dYaw;
    this.target.pitch = clamp(this.target.pitch + dPitch, -1.45, 1.45);
  }

  zoom(factor) {
    this.target.distance = clamp(this.target.distance * factor, this.minDistance, this.maxDistance);
  }

  set({ yaw, pitch, distance }) {
    if (yaw !== undefined) this.target.yaw = yaw;
    if (pitch !== undefined) this.target.pitch = clamp(pitch, -1.45, 1.45);
    if (distance !== undefined) this.target.distance = clamp(distance, this.minDistance, this.maxDistance);
  }

  /** Aproxima o estado atual do alvo (amortecimento exponencial independente de FPS). */
  update(dt, smoothing = 6) {
    const k = 1 - Math.exp(-smoothing * dt);
    for (const key of ['yaw', 'pitch', 'distance']) {
      this.current[key] += (this.target[key] - this.current[key]) * k;
    }
  }

  get position() {
    return orbitPosition(this.current.yaw, this.current.pitch, this.current.distance);
  }

  get matrix() {
    return lookAt(this.position, [0, 0, 0], this.roll);
  }
}
