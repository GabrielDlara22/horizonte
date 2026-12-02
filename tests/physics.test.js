import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  schwarzschildRadius, SOLAR_MASS, orbitalVelocity, dopplerFactor, gravitationalShift,
  diskTemperature, blackbodyRGB, rayWithImpact, weakFieldDeflection, traceRay,
  CRITICAL_IMPACT, PHOTON_SPHERE, ISCO, stepSize,
} from '../src/physics.js';
import { blackholeFrag } from '../src/shaders/blackhole.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} esperado ${b} ± ${tol}, obtido ${a}`);

describe('constantes e grandezas físicas', () => {
  test('raio de Schwarzschild do Sol ≈ 2,95 km', () => {
    close(schwarzschildRadius(SOLAR_MASS), 2953, 5);
  });

  test('raio de Schwarzschild da Terra ≈ 8,9 mm', () => {
    close(schwarzschildRadius(5.972e24), 0.00887, 0.0001);
  });

  test('esfera de fótons, ISCO e parâmetro crítico', () => {
    assert.equal(PHOTON_SPHERE, 1.5);
    assert.equal(ISCO, 3);
    close(CRITICAL_IMPACT, 2.598, 0.001);
  });

  test('velocidade orbital na ISCO é c/2', () => {
    close(orbitalVelocity(3), 0.5, 1e-12);
    assert.ok(orbitalVelocity(10) < orbitalVelocity(3), 'mais longe, mais devagar');
  });
});

describe('relatividade', () => {
  test('Doppler: aproximando > 1, afastando < 1, transversal = 1/γ', () => {
    const beta = 0.5;
    assert.ok(dopplerFactor(beta, 1) > 1);
    assert.ok(dopplerFactor(beta, -1) < 1);
    close(dopplerFactor(beta, 1), Math.sqrt((1 + beta) / (1 - beta)), 1e-12);
    close(dopplerFactor(beta, 0), Math.sqrt(1 - beta * beta), 1e-12, 'efeito Doppler transversal');
  });

  test('desvio gravitacional: zero no horizonte, ~1 longe', () => {
    assert.equal(gravitationalShift(1), 0);
    close(gravitationalShift(1e6), 1, 1e-6);
  });
});

describe('integração dos raios de luz (o mesmo algoritmo do shader)', () => {
  test('deflexão bate com a previsão de campo fraco (erro < 1%)', () => {
    for (const b of [20, 50, 100]) {
      const r = rayWithImpact(b);
      assert.equal(r.captured, false);
      const rel = Math.abs(r.deflection / weakFieldDeflection(b) - 1);
      assert.ok(rel < 0.01, `b=${b}: erro relativo ${(rel * 100).toFixed(2)}%`);
    }
  });

  test('luz do Sol rasante: 1,75 segundo de arco (teste de Eddington, 1919)', () => {
    const rSun = 6.957e8;
    const b = rSun / schwarzschildRadius(SOLAR_MASS); // parâmetro de impacto em rs
    const arcsec = (weakFieldDeflection(b) * 180 * 3600) / Math.PI;
    close(arcsec, 1.75, 0.01);
  });

  test('captura acontece exatamente abaixo do parâmetro crítico ≈ 2,598', () => {
    assert.equal(rayWithImpact(CRITICAL_IMPACT - 0.02).captured, true);
    assert.equal(rayWithImpact(CRITICAL_IMPACT + 0.02).captured, false);
  });

  test('raios que escapam por pouco orbitam perto da esfera de fótons', () => {
    const r = rayWithImpact(CRITICAL_IMPACT + 0.005);
    assert.equal(r.captured, false);
    close(r.minR, PHOTON_SPHERE, 0.15);
    // (a deflexão aqui pode passar de 360°: o raio dá voltas no buraco antes de escapar)
  });

  test('sem gravidade, a luz segue em linha reta', () => {
    const r = traceRay([-400, 5, 0], [1, 0, 0], { gravity: 0, escapeRadius: 401 });
    close(r.deflection, 0, 1e-9);
  });

  test('raio apontado para o centro é capturado', () => {
    assert.equal(traceRay([30, 0, 0], [-1, 0, 0]).captured, true);
  });

  test('passo adaptativo: menor perto do horizonte', () => {
    assert.ok(stepSize(1.2) < stepSize(10));
    assert.ok(stepSize(1000) <= 2.5);
  });
});

describe('disco e cor', () => {
  test('perfil de temperatura: zero na borda interna e pico ≈ 1 em r ≈ 1,36 r_in', () => {
    assert.equal(diskTemperature(1), 0);
    close(diskTemperature(49 / 36), 1, 0.001);
    assert.ok(diskTemperature(1.36) > diskTemperature(3));
  });

  test('corpo negro: frio é avermelhado, quente é azulado', () => {
    const [r1, , b1] = blackbodyRGB(2500);
    const [r2, , b2] = blackbodyRGB(15000);
    assert.ok(r1 > b1, 'estrela fria: mais vermelho que azul');
    assert.ok(b2 > r2, 'estrela quente: mais azul que vermelho');
    assert.deepEqual(blackbodyRGB(6600).map((v) => Math.round(v * 10)), [10, 10, 10]);
  });
});

describe('o shader usa as mesmas fórmulas validadas aqui', () => {
  test('passo adaptativo, aceleração, normalização do disco e Doppler', () => {
    for (const snippet of [
      'clamp(0.06 * r * pow(r, 0.25), 0.015, 2.5)',
      '-1.5 * h2 * npos / pow(length(npos), 5.0)',
      '/ 0.4881',
      'sqrt(1.0 / (2.0 * (r - 1.0)))',
      '1.0 / (gamma * (1.0 - beta * cosT))',
      '99.4708025861 * log(t) - 161.1195681661',
    ]) assert.ok(blackholeFrag.includes(snippet), `shader deveria conter: ${snippet}`);
  });
});
