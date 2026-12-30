// Конфигурация APEX DRIVE — референс: «Горный серпантин»
// Целевое устройство: Tecno Pova Neo 3 (Helio G85 / Mali-G52 / 720x1640 / Android 14)

export const ROAD = {
  lanes: 2,
  laneWidth: 4.3,
  halfWidth: 4.3,
  shoulder: 1.15,
  chunkLength: 40,
  subStep: 5,
  period: 4200,
  cliffHeight: 18,      // скала справа
  slopeDrop: 9,         // склон слева
};

export const PHYSICS = {
  maxSpeed: 72,         // ~259 км/ч
  nitroMaxSpeed: 88,    // ~317 км/ч
  accel: 18,
  brake: 38,
  drag: 0.0034,
  coastDrag: 0.7,
  offRoadDrag: 16,
  offRoadMaxSpeed: 30,
  steerRate: 6.0,
  steerSmooth: 10,
  centrifugal: 0.62,
  nitroPower: 26,
  nitroDrain: 25,
  nitroRegen: 2.0,
  nitroNearMiss: 15,
  nitroOvertake: 7,
  crashPenalty: 0.40,
  maxHealth: 3,
};

export const QUALITY = {
  low: {
    label: 'Низкое',
    chunks: 14,
    pixelRatio: 1.0,
    treesPerChunk: 4,
    shadows: false,
    antialias: false,
    shadowSize: 512,
    envMap: false,
    particles: 14,
    traffic: 6,
    fogFar: 480,
    terrainCols: 4,
  },
  medium: {
    label: 'Среднее',
    chunks: 20,
    pixelRatio: 1.0,
    treesPerChunk: 9,
    shadows: true,
    shadowSize: 512,
    antialias: false,
    envMap: true,
    particles: 28,
    traffic: 8,
    fogFar: 700,
    terrainCols: 6,
  },
  high: {
    label: 'Высокое',
    chunks: 26,
    pixelRatio: 1.25,
    treesPerChunk: 13,
    shadows: true,
    shadowSize: 1024,
    antialias: true,
    envMap: true,
    particles: 44,
    traffic: 10,
    fogFar: 950,
    terrainCols: 8,
  },
};

export const COLORS = {
  skyTop: 0x2a76c8,
  skyHorizon: 0xbcdcf5,
  fog: 0xa9cbe8,
  sun: 0xfff4dc,
  asphalt: 0x2c2f34,
};

export const STORAGE_KEY = 'apex_drive_v2_save';

export function detectDefaultQuality() {
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '');
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  if (!mobile) return 'high';
  if (cores <= 4 || memory <= 4) return 'low';
  return 'medium';
}
