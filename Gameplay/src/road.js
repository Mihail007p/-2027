// Бесконечная горная трасса: периодическая кривизна и профиль высот
import { ROAD } from './config.js?v=18';

const P = ROAD.period;
const STEP = ROAD.subStep;
const COUNT = Math.round(P / STEP);
const TAU = Math.PI * 2;

const CURVE_HARMONICS = [
  { a: 0.0030, n: 1, phase: 0.35 },
  { a: 0.0020, n: 2, phase: 2.40 },
  { a: 0.0011, n: 3, phase: 4.85 },
  { a: 0.0005, n: 5, phase: 1.15 },
];

const SLOPE_HARMONICS = [
  { b: 0.042, n: 1, phase: 0.9 },
  { b: 0.024, n: 3, phase: 3.1 },
  { b: 0.011, n: 6, phase: 5.2 },
];

export function curvatureAt(s) {
  let c = 0;
  for (const h of CURVE_HARMONICS) c += h.a * Math.sin((TAU * h.n * s) / P + h.phase);
  return c;
}

export function slopeAt(s) {
  let v = 0;
  for (const h of SLOPE_HARMONICS) v += h.b * Math.sin((TAU * h.n * s) / P + h.phase);
  return v;
}

export function headingAt(s) {
  let h = 0;
  for (const item of CURVE_HARMONICS) {
    const k = (TAU * item.n) / P;
    h += (item.a / k) * (Math.cos(item.phase) - Math.cos(k * s + item.phase));
  }
  return h;
}

export function elevationAt(s) {
  let y = 0;
  for (const item of SLOPE_HARMONICS) {
    const k = (TAU * item.n) / P;
    y += (item.b / k) * (Math.cos(item.phase) - Math.cos(k * s + item.phase));
  }
  return y;
}

const tableX = new Float64Array(COUNT + 1);
const tableZ = new Float64Array(COUNT + 1);
for (let i = 1; i <= COUNT; i++) {
  const s0 = (i - 1) * STEP;
  const s1 = i * STEP;
  const h0 = headingAt(s0);
  const h1 = headingAt(s1);
  tableX[i] = tableX[i - 1] + 0.5 * STEP * (Math.sin(h0) + Math.sin(h1));
  tableZ[i] = tableZ[i - 1] + 0.5 * STEP * (Math.cos(h0) + Math.cos(h1));
}
const PERIOD_DX = tableX[COUNT];
const PERIOD_DZ = tableZ[COUNT];

function interp(table, s) {
  const f = s / STEP;
  const i = Math.min(COUNT - 1, Math.floor(f));
  return table[i] + (table[i + 1] - table[i]) * (f - i);
}

/** Точка центральной линии: +Z локально вперёд, +X вправо */
export function sampleRoad(s, out = {}) {
  const k = Math.floor(s / P);
  const r = s - k * P;
  const h = headingAt(r);
  out.x = interp(tableX, r) + k * PERIOD_DX;
  out.y = elevationAt(r);
  out.z = interp(tableZ, r) + k * PERIOD_DZ;
  out.heading = h;
  out.slope = slopeAt(r);
  out.curvature = curvatureAt(r);
  out.fx = Math.sin(h);
  out.fz = Math.cos(h);
  // Машина смотрит вдоль +Z, поэтому экранное «вправо» = forward × up = (-cos h, 0, sin h)
  out.rx = -Math.cos(h);
  out.rz = Math.sin(h);
  return out;
}

/** Высота рельефа относительно дороги в точке (s, lateral) — для стыковки чанков */
export function terrainHeight(s, lateral) {
  const n1 = Math.sin(s * 0.017 + lateral * 0.06) * 2.4;
  const n2 = Math.sin(s * 0.041 - lateral * 0.11) * 1.1;
  const noise = n1 + n2;
  const edge = ROAD.halfWidth + ROAD.shoulder;
  if (lateral > edge) {
    // Скала справа поднимается уступами
    const d = lateral - edge;
    const rise = Math.min(ROAD.cliffHeight, d * 0.72 + Math.max(0, d - 12) * 0.45);
    return rise + noise * Math.min(1, d / 8);
  }
  if (lateral < -edge) {
    // Склон слева уходит вниз к лесу
    const d = -lateral - edge;
    return -Math.min(ROAD.slopeDrop, d * 0.22) + noise * Math.min(1, d / 10);
  }
  return -0.08;
}

export function laneCenter(lane) {
  return -ROAD.halfWidth + ROAD.laneWidth * (lane + 0.5);
}
