// Configurações padrão e cenas prontas.

export const DEFAULTS = Object.freeze({
  gravity: true,
  doppler: 0,
  beaming: 0.35,
  diskTemp: 3800,
  diskBright: 1.4,
  diskOut: 13,
  showDisk: true,
  timeScale: 1,
  distance: 26,
  fov: 58,
  bloom: 0.7,
  exposure: 1.1,
  autoRotate: true,
  quality: 'auto',
});

export const PRESETS = {
  classico: {
    label: '🎬 Clássico: o visual de cinema, sem Doppler',
    settings: { doppler: 0, beaming: 0.2 },
    camera: { pitch: 0.08, distance: 26 },
  },
  realista: {
    label: '🔭 Realista: Doppler e intensificação relativística completos',
    settings: { doppler: 1, beaming: 0.8, diskTemp: 4000, diskBright: 1.6, exposure: 1.3 },
    camera: { pitch: 0.12, distance: 24 },
  },
  topo: {
    label: '🌀 Vista de cima: o disco girando como um furacão',
    settings: { diskTemp: 4300, beaming: 0.3, diskBright: 0.9 },
    camera: { pitch: 1.35, distance: 30 },
  },
  rasante: {
    label: '✈️ Rasante: câmera quase no plano do disco',
    settings: { diskTemp: 3600, beaming: 0.4, fov: 70 },
    camera: { pitch: 0.015, distance: 17 },
  },
  sem: {
    label: '📏 Sem gravidade: compare como seria se a luz andasse em linha reta',
    settings: { gravity: false },
    camera: { pitch: 0.12, distance: 26 },
  },
  perto: {
    label: '🕳️ Na borda: a 6 rs do centro, o céu inteiro distorcido',
    settings: { diskTemp: 3600, fov: 90, diskOut: 16, diskBright: 0.7, exposure: 0.85, bloom: 0.5 },
    camera: { pitch: 0.2, distance: 6 },
  },
};

/** Formata metros em uma unidade legível. */
export function formatLength(m) {
  const fmt = (v, unit) => `${v.toLocaleString('pt-BR', { maximumSignificantDigits: 3 })} ${unit}`;
  if (m < 0.01) return fmt(m * 1000, 'mm');
  if (m < 1) return fmt(m * 100, 'cm');
  if (m < 1000) return fmt(m, 'm');
  const AU = 1.496e11;
  if (m < AU * 0.1) return fmt(m / 1000, 'km');
  return `${fmt(m / AU, 'UA')} (${fmt(m / 1000 / 1e9, 'bilhões de km')})`;
}
