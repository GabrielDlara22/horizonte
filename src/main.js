import { Renderer } from './renderer.js';
import { OrbitCamera } from './camera.js';
import { schwarzschildRadius, ISCO } from './physics.js';
import { PRESETS, DEFAULTS, formatLength } from './settings.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#view');

// ---------- Estado ----------
const settings = { ...DEFAULTS };
const camera = new OrbitCamera({ yaw: 0.6, pitch: 0.1, distance: settings.distance });
let renderer;

try {
  renderer = new Renderer(canvas);
} catch (err) {
  showFatal(err);
  throw err;
}

function showFatal(err) {
  const box = $('#error');
  box.hidden = false;
  box.innerHTML = `<div><h2>NÃO FOI POSSÍVEL INICIAR</h2>
    <p>Este projeto precisa de WebGL2 (Chrome, Edge, Firefox ou Safari atualizados, com aceleração de hardware ligada).</p>
    <code></code></div>`;
  box.querySelector('code').textContent = err.message;
  $('#intro').hidden = true;
}

// ---------- Controles do painel ----------
const bindings = [
  // id, chave, formatação
  ['doppler', 'doppler', (v) => `${Math.round(v * 100)}%`],
  ['beaming', 'beaming', (v) => `${Math.round(v * 100)}%`],
  ['temp', 'diskTemp', (v) => `${Math.round(v).toLocaleString('pt-BR')} K`],
  ['bright', 'diskBright', (v) => `${v.toFixed(2)}×`],
  ['outer', 'diskOut', (v) => `${v.toFixed(1)} rs`],
  ['speed', 'timeScale', (v) => `${v.toFixed(1)}×`],
  ['dist', 'distance', (v) => `${v.toFixed(1)} rs`],
  ['fov', 'fov', (v) => `${Math.round(v)}°`],
  ['bloom', 'bloom', (v) => v.toFixed(2)],
  ['exposure', 'exposure', (v) => v.toFixed(2)],
];

for (const [id, key, fmt] of bindings) {
  const input = $(`#${id}`);
  const out = $(`#${id}-out`);
  input.addEventListener('input', () => {
    settings[key] = Number(input.value);
    out.textContent = fmt(settings[key]);
    if (key === 'distance') camera.set({ distance: settings.distance });
    clearPresetHighlight();
  });
}

function syncInputs() {
  for (const [id, key, fmt] of bindings) {
    $(`#${id}`).value = settings[key];
    $(`#${id}-out`).textContent = fmt(settings[key]);
  }
  $('#gravity').checked = settings.gravity;
  $('#show-disk').checked = settings.showDisk;
  $('#autorotate').checked = settings.autoRotate;
}

$('#gravity').addEventListener('change', (e) => { settings.gravity = e.target.checked; clearPresetHighlight(); });
$('#show-disk').addEventListener('change', (e) => { settings.showDisk = e.target.checked; });
$('#autorotate').addEventListener('change', (e) => { settings.autoRotate = e.target.checked; });
$('#quality').addEventListener('change', (e) => {
  settings.quality = e.target.value;
  if (e.target.value !== 'auto') resolutionScale = Number(e.target.value);
});

function clearPresetHighlight() {
  document.querySelectorAll('[data-preset]').forEach((b) => b.classList.remove('active'));
}

function applyPreset(name) {
  const p = PRESETS[name];
  if (!p) return;
  Object.assign(settings, { ...DEFAULTS, ...p.settings, quality: settings.quality, autoRotate: settings.autoRotate });
  camera.set(p.camera);
  settings.distance = p.camera.distance ?? settings.distance;
  syncInputs();
  clearPresetHighlight();
  document.querySelector(`[data-preset="${name}"]`)?.classList.add('active');
  toast(p.label);
}

document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => applyPreset(b.dataset.preset)));

// ---------- Painel recolhível e "o que estou vendo" ----------
$('#collapse').addEventListener('click', () => $('#panel').classList.toggle('collapsed'));
$('#learn-toggle').addEventListener('click', () => {
  const body = $('#learn-body');
  body.hidden = !body.hidden;
  $('#learn-toggle').textContent = body.hidden ? '🔭 O que estou vendo?' : '✕ Fechar explicações';
});

function updateMass() {
  const m = Number($('#mass').value);
  const rs = schwarzschildRadius(m);
  $('#mass-out').innerHTML =
    `Horizonte de eventos: <b>${formatLength(rs)}</b> de raio.<br>` +
    `Sombra visível: <b>${formatLength(rs * 2.598)}</b>. Borda interna do disco: <b>${formatLength(rs * ISCO)}</b>.`;
}
$('#mass').addEventListener('change', updateMass);
updateMass();

// ---------- Interação com a câmera ----------
let dragging = false, lastX = 0, lastY = 0, idleSince = performance.now();
const pointers = new Map();
let pinchDist = 0;

function dismissIntro() { $('#intro').classList.add('gone'); }

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  dragging = true; lastX = e.clientX; lastY = e.clientY;
  idleSince = performance.now();
  dismissIntro();
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinchDist) camera.zoom(pinchDist / d);
    pinchDist = d;
    syncDistance();
    return;
  }
  if (!dragging) return;
  camera.rotate(-(e.clientX - lastX) * 0.005, (e.clientY - lastY) * 0.004);
  lastX = e.clientX; lastY = e.clientY;
  idleSince = performance.now();
});
const endPointer = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinchDist = 0; if (!pointers.size) dragging = false; };
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  camera.zoom(Math.exp(e.deltaY * 0.0012));
  syncDistance();
  idleSince = performance.now();
  dismissIntro();
}, { passive: false });

function syncDistance() {
  settings.distance = camera.target.distance;
  $('#dist').value = settings.distance;
  $('#dist-out').textContent = `${settings.distance.toFixed(1)} rs`;
}

// ---------- Teclado ----------
let paused = false;
let cinema = false;
let cinemaTime = 0;

function toggleCinema(force) {
  cinema = force ?? !cinema;
  document.body.classList.toggle('hide-ui', cinema);
  cinemaTime = 0;
  toast(cinema ? '🎥 Modo cinema — aperte C ou Esc para sair' : 'Modo cinema desligado');
}

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'h') document.body.classList.toggle('hide-ui');
  if (k === 'c') toggleCinema();
  if (k === 'escape' && cinema) toggleCinema(false);
  if (k === 'p') screenshot();
  if (k === 'g') { settings.gravity = !settings.gravity; syncInputs(); toast(settings.gravity ? 'Lente gravitacional ligada' : 'Sem gravidade: luz em linha reta'); }
  if (k === ' ') { e.preventDefault(); paused = !paused; toast(paused ? '⏸ Tempo pausado' : '▶ Tempo correndo'); }
  dismissIntro();
});
$('#cinema').addEventListener('click', () => toggleCinema(true));
$('#shot').addEventListener('click', screenshot);

function screenshot() {
  canvas.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `horizonte-${Date.now()}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('📸 Foto salva');
  });
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- Qualidade adaptativa ----------
let resolutionScale = 0.6;
let frameTimes = [];
let lastAdjust = 0;

function adaptQuality(now, dt) {
  frameTimes.push(dt);
  if (frameTimes.length > 30) frameTimes.shift();
  if (settings.quality !== 'auto' || now - lastAdjust < 700 || frameTimes.length < 20) return;
  const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
  const fps = 1 / avg;
  if (fps < 42 && resolutionScale > 0.3) { resolutionScale = Math.max(0.3, resolutionScale - 0.08); lastAdjust = now; frameTimes = []; }
  else if (fps > 57 && resolutionScale < 1) { resolutionScale = Math.min(1, resolutionScale + 0.05); lastAdjust = now; frameTimes = []; }
}

// ---------- Loop principal ----------
let simTime = 0;
let last = performance.now();
let fpsSmooth = 60;
let statsTimer = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!paused) simTime += dt * settings.timeScale;

  if (cinema) {
    // Voo de câmera automático
    cinemaTime += dt;
    camera.set({
      yaw: camera.target.yaw + dt * 0.08,
      pitch: 0.05 + 0.32 * Math.sin(cinemaTime * 0.11),
      distance: 19 + 9 * Math.sin(cinemaTime * 0.07 + 1),
    });
    camera.roll = 0.08 * Math.sin(cinemaTime * 0.13);
  } else {
    camera.roll *= 0.95;
    if (settings.autoRotate && now - idleSince > 2500) camera.rotate(dt * 0.035, 0);
  }
  camera.update(dt, cinema ? 1.5 : 6);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(window.innerWidth * dpr);
  const h = Math.round(window.innerHeight * dpr);
  renderer.resize(w, h, resolutionScale);

  const near = camera.current.distance < 8;
  renderer.render({
    uCamPos: camera.position,
    uCamRot: camera.matrix,
    uFov: (settings.fov * Math.PI) / 180,
    uTime: simTime,
    uGravity: settings.gravity ? 1 : 0,
    uDiskIn: ISCO,
    uDiskOut: settings.diskOut,
    uDiskTemp: settings.diskTemp,
    uDiskBright: settings.diskBright,
    uDoppler: settings.doppler,
    uBeaming: settings.beaming,
    uStars: 1,
    uQuality: near ? 1.3 : 1,
    uMaxSteps: near ? 700 : 420,
    uShowDisk: settings.showDisk ? 1 : 0,
  }, { bloom: settings.bloom, exposure: settings.exposure, threshold: 0.75 });

  adaptQuality(now, dt);
  fpsSmooth += (1 / Math.max(dt, 1e-3) - fpsSmooth) * 0.05;
  statsTimer += dt;
  if (statsTimer > 0.5) {
    statsTimer = 0;
    const s = renderer.size;
    $('#stats').textContent = `${Math.round(fpsSmooth)} fps · ${s.sw}×${s.sh} · ${renderer.hdr ? 'HDR' : 'LDR'}`;
  }
  requestAnimationFrame(frame);
}

syncInputs();
setTimeout(dismissIntro, 5000);
requestAnimationFrame(frame);

// Atalho para testes/automação
window.horizonte = { settings, camera, applyPreset, get scale() { return resolutionScale; }, set scale(v) { resolutionScale = v; } };
