// Бесконечный горный серпантин: плавная кривизна и профиль высот
export const SEG = 8;        // длина сегмента дороги, м
export const ROAD_W = 8.6;   // 2 полосы × 4.3 м
export const PERIOD = 4200;  // период повтора трассы, м

const HARMONICS = [
  { a: 0.0032, n: 1, p: 0.35 },
  { a: 0.0021, n: 2, p: 2.40 },
  { a: 0.0012, n: 3, p: 4.85 },
  { a: 0.0005, n: 5, p: 1.15 },
];
const HILLS = [
  { b: 0.045, n: 1, p: 0.9 },
  { b: 0.024, n: 3, p: 3.1 },
  { b: 0.010, n: 6, p: 5.2 },
];
const TAU = Math.PI * 2;

export function curvatureAt(s) {
  let c = 0;
  for (const h of HARMONICS) c += h.a * Math.sin((TAU * h.n * s) / PERIOD + h.p);
  return c;
}

export function slopeAt(s) {
  let v = 0;
  for (const h of HILLS) v += h.b * Math.sin((TAU * h.n * s) / PERIOD + h.p);
  return v;
}

export function elevationAt(s) {
  let y = 0;
  for (const h of HILLS) {
    const k = (TAU * h.n) / PERIOD;
    y += (h.b / k) * (Math.cos(h.p) - Math.cos(k * s + h.p));
  }
  return y;
}

/** Смещение центра дороги относительно касательной в точке camS на расстоянии ds вперёд */
export function lateralDrift(camS, ds) {
  // Интегрируем кривизну с шагом 8 м (достаточно для плавной перспективы)
  let angle = 0, x = 0;
  const steps = Math.ceil(ds / SEG);
  const h = ds / steps;
  for (let i = 0; i < steps; i++) {
    const s = camS + (i + 0.5) * h;
    angle += curvatureAt(s) * h;
    x += Math.sin(angle) * h;
  }
  return x;
}

/** Высота дороги относительно касательной в точке camS */
export function heightRel(camS, ds) {
  return elevationAt(camS + ds) - elevationAt(camS) - slopeAt(camS) * ds;
}
