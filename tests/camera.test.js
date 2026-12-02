import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { OrbitCamera, orbitPosition, lookAt, applyMat3 } from '../src/camera.js';
import { PRESETS, DEFAULTS, formatLength } from '../src/settings.js';

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `esperado ${b}, obtido ${a}`);

describe('câmera orbital', () => {
  test('posição esférica', () => {
    const [x, y, z] = orbitPosition(0, 0, 10);
    close(x, 0); close(y, 0); close(z, 10);
    close(orbitPosition(0, Math.PI / 2, 5)[1], 5);
  });

  test('lookAt: o eixo -z da câmera aponta para o alvo', () => {
    const eye = [3, 4, 12];
    const m = lookAt(eye);
    const forward = applyMat3(m, [0, 0, -1]);
    const len = Math.hypot(...eye);
    forward.forEach((v, i) => close(v, -eye[i] / len, 1e-9));
  });

  test('matriz é ortonormal', () => {
    const m = lookAt([5, 2, -7], [0, 0, 0], 0.3);
    const cols = [m.slice(0, 3), m.slice(3, 6), m.slice(6, 9)];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) close(dot(cols[i], cols[j]), i === j ? 1 : 0, 1e-9);
  });

  test('limites de zoom e inclinação', () => {
    const cam = new OrbitCamera();
    cam.zoom(0.0001);
    assert.equal(cam.target.distance, cam.minDistance);
    cam.zoom(1e6);
    assert.equal(cam.target.distance, cam.maxDistance);
    cam.rotate(0, 100);
    assert.ok(cam.target.pitch < Math.PI / 2);
  });

  test('suavização converge para o alvo', () => {
    const cam = new OrbitCamera({ distance: 10 });
    cam.set({ distance: 40 });
    for (let i = 0; i < 300; i++) cam.update(1 / 60);
    close(cam.current.distance, 40, 1e-3);
  });
});

describe('configurações', () => {
  test('cenas só usam chaves conhecidas e câmeras válidas', () => {
    for (const [name, p] of Object.entries(PRESETS)) {
      for (const key of Object.keys(p.settings)) assert.ok(key in DEFAULTS, `${name}: chave desconhecida ${key}`);
      assert.ok(p.label.length > 5);
      if (p.camera.distance) assert.ok(p.camera.distance >= 4 && p.camera.distance <= 80);
    }
  });

  test('formatLength escolhe unidades legíveis', () => {
    assert.equal(formatLength(0.00887), '8,87 mm');
    assert.equal(formatLength(2953), '2,95 km');
    assert.match(formatLength(1.27e10), /km/);
    assert.match(formatLength(1.9e13), /UA/);
  });
});
