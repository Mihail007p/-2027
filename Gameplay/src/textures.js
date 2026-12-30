// Все текстуры рисуются один раз в offscreen-canvas при старте.
// Никаких WebGL-сэмплеров и никаких сетевых файлов: в Brave отображаются гарантированно.

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
let seed = 20271230;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function noise(ctx, w, h, amp, base) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amp;
    d[i] = Math.max(0, Math.min(255, base[0] + n));
    d[i + 1] = Math.max(0, Math.min(255, base[1] + n));
    d[i + 2] = Math.max(0, Math.min(255, base[2] + n));
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
function blotches(ctx, w, h, count, colors, rmin, rmax) {
  for (let i = 0; i < count; i++) {
    const x = rnd() * w, y = rnd() * h, r = rmin + rnd() * (rmax - rmin);
    ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 6.2832); ctx.fill();
    }
  }
}

/** Асфальт одного сегмента (8 м): зерно, колеи, белые края, штрих центра */
function asphalt() {
  const [c, ctx] = cv(256, 256);
  noise(ctx, 256, 256, 36, [60, 63, 68]);
  blotches(ctx, 256, 256, 36, ['rgba(20,22,25,0.16)', 'rgba(125,128,134,0.12)'], 6, 26);
  for (const cx of [64, 192]) {
    const g = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    g.addColorStop(0, 'rgba(10,12,14,0)');
    g.addColorStop(0.35, 'rgba(10,12,14,0.24)');
    g.addColorStop(0.65, 'rgba(10,12,14,0.24)');
    g.addColorStop(1, 'rgba(10,12,14,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 28, 0, 56, 256);
  }
  ctx.strokeStyle = 'rgba(15,17,20,0.32)'; ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    let x = rnd() * 256, y = rnd() * 256;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 18; y += (rnd() - 0.5) * 18; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // Краевые линии и пунктир (штрих занимает ~45% сегмента)
  ctx.fillStyle = 'rgba(244,247,250,0.95)';
  ctx.fillRect(7, 0, 6, 256);
  ctx.fillRect(243, 0, 6, 256);
  ctx.fillRect(125, 12, 6, 118);
  return c;
}

function grass() {
  const [c, ctx] = cv(256, 256);
  noise(ctx, 256, 256, 28, [148, 116, 66]);
  blotches(ctx, 256, 256, 44, ['rgba(96,78,40,0.30)', 'rgba(178,148,84,0.26)', 'rgba(120,104,52,0.16)'], 8, 26);
  const cols = ['#7a6a34', '#8f7c3c', '#a38c46', '#6d6a30', '#b09a52'];
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * 256, y = rnd() * 256, len = 3 + rnd() * 8;
    ctx.strokeStyle = cols[Math.floor(rnd() * cols.length)];
    ctx.lineWidth = 1 + rnd() * 0.7;
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      if (x + dx < -12 || x + dx > 268 || y + dy < -12 || y + dy > 268) continue;
      ctx.beginPath(); ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx + (rnd() - 0.5) * 3, y + dy - len); ctx.stroke();
    }
  }
  return c;
}

function rock() {
  const [c, ctx] = cv(256, 256);
  noise(ctx, 256, 256, 30, [122, 94, 74]);
  for (let y = 0; y < 256; y += 7 + Math.floor(rnd() * 10)) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(70,52,38,0.26)' : 'rgba(196,164,128,0.22)';
    ctx.fillRect(0, y, 256, 2 + rnd() * 6);
  }
  const facet = ['rgba(66,48,34,0.22)', 'rgba(198,168,132,0.24)', 'rgba(128,88,58,0.20)'];
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 8 + rnd() * 24;
    ctx.fillStyle = facet[Math.floor(rnd() * facet.length)];
    ctx.beginPath();
    const n = 5 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.2832, rr = r * (0.6 + rnd() * 0.7);
      ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(45,42,38,0.45)';
  for (let i = 0; i < 20; i++) {
    let x = rnd() * 256, y = rnd() * 256;
    ctx.lineWidth = 0.8 + rnd() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 34; y += rnd() * 20; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return c;
}

function concrete() {
  const [c, ctx] = cv(128, 256);
  noise(ctx, 128, 256, 22, [206, 198, 186]);
  blotches(ctx, 128, 256, 26, ['rgba(140,128,112,0.16)', 'rgba(240,232,220,0.16)'], 5, 18);
  ctx.fillStyle = 'rgba(85,90,88,0.55)';
  ctx.fillRect(0, 0, 128, 2); ctx.fillRect(0, 128, 128, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(0, 2, 128, 2); ctx.fillRect(0, 130, 128, 2);
  for (let i = 0; i < 10; i++) {
    const x = rnd() * 128, y = rnd() * 200;
    const g = ctx.createLinearGradient(x, y, x, y + 45);
    g.addColorStop(0, 'rgba(100,105,100,0.18)'); g.addColorStop(1, 'rgba(100,105,100,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, 2 + rnd() * 4, 45);
  }
  return c;
}

/** Сосна с ярусами хвои и стволом (прозрачный фон) */
function pine() {
  const [c, ctx] = cv(128, 256);
  // Ствол
  const tg = ctx.createLinearGradient(56, 0, 72, 0);
  tg.addColorStop(0, '#4a3322'); tg.addColorStop(0.5, '#76523a'); tg.addColorStop(1, '#3b2819');
  ctx.fillStyle = tg; ctx.fillRect(58, 186, 12, 68);
  // Ярусы от нижнего к верхнему
  const tiers = [
    { y: 196, w: 62, h: 66, c1: '#163b1c', c2: '#2b642c' },
    { y: 150, w: 52, h: 62, c1: '#1b4621', c2: '#357434' },
    { y: 106, w: 42, h: 58, c1: '#205025', c2: '#3f8039' },
    { y: 62, w: 30, h: 52, c1: '#265a29', c2: '#4a8b40' },
  ];
  for (const t of tiers) {
    ctx.beginPath();
    ctx.moveTo(64, t.y - t.h);
    ctx.lineTo(64 - t.w, t.y);
    ctx.quadraticCurveTo(64, t.y + 12, 64 + t.w, t.y);
    ctx.closePath();
    const g = ctx.createLinearGradient(64 - t.w, t.y, 64 + t.w, t.y);
    g.addColorStop(0, t.c1); g.addColorStop(0.45, t.c2); g.addColorStop(1, t.c1);
    ctx.fillStyle = g; ctx.fill();
    // Игольчатые штрихи
    for (let i = 0; i < 60; i++) {
      const f = rnd();
      const yy = t.y - t.h + f * t.h;
      const half = t.w * f;
      const xx = 64 + (rnd() - 0.5) * 2 * half;
      ctx.strokeStyle = rnd() < 0.5 ? 'rgba(12,40,16,0.45)' : 'rgba(120,170,90,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + (rnd() - 0.5) * 6, yy - 4 - rnd() * 5); ctx.stroke();
    }
  }
  return c;
}

function cloud() {
  const [c, ctx] = cv(256, 120);
  const puffs = [
    [70, 78, 44], [110, 62, 52], [155, 68, 46], [190, 82, 34], [45, 86, 30],
  ];
  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x, y - r * 0.2, 2, x, y, r);
    g.addColorStop(0, 'rgba(255,244,224,0.95)');
    g.addColorStop(0.65, 'rgba(250,214,168,0.62)');
    g.addColorStop(1, 'rgba(244,196,150,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  return c;
}

/** Панорама гор: два хребта с гранями, снежными вершинами и дымкой */
function mountains(w = 2048, h = 420) {
  const [c, ctx] = cv(w, h);
  const layer = (baseY, amp, seed, snowLine, colRock, colLight, colSnow, haze) => {
    const pts = [];
    const step = 28;
    for (let x = -step; x <= w + step; x += step) {
      const a = x / w * 6.2832;
      const n = Math.sin(a * 5 + seed) * 0.5 + Math.sin(a * 11 + seed * 2) * 0.3
              + Math.sin(a * 23 + seed * 3) * 0.2;
      const jag = (hash(x * 0.13 + seed) - 0.5) * 0.35;
      const peak = baseY - amp * (0.55 + 0.45 * (n + jag));
      pts.push([x, peak]);
    }
    ctx.beginPath();
    ctx.moveTo(-step, h);
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(w + step, h);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, baseY - amp, 0, h);
    g.addColorStop(0, colLight);
    g.addColorStop(1, colRock);
    ctx.fillStyle = g; ctx.fill();
    // Снежные шапки и грани
    for (let i = 1; i < pts.length - 1; i++) {
      const [x, y] = pts[i];
      if (y < snowLine) {
        const depth = Math.min(1, (snowLine - y) / (amp * 0.6));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(pts[i - 1][0], pts[i - 1][1] + (pts[i - 1][1] > snowLine ? 0 : 18 + depth * 34));
        ctx.lineTo(x - 10, y + 22 + depth * 30);
        ctx.lineTo(x + 12, y + 18 + depth * 28);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1] + (pts[i + 1][1] > snowLine ? 0 : 20 + depth * 34));
        ctx.closePath();
        ctx.fillStyle = colSnow; ctx.fill();
        // Теневая грань
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 12, y + 18 + depth * 28);
        ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
        ctx.closePath();
        ctx.fillStyle = 'rgba(120,96,72,0.22)'; ctx.fill();
      }
    }
    if (haze) {
      const hg = ctx.createLinearGradient(0, baseY - 10, 0, h);
      hg.addColorStop(0, 'rgba(228,198,152,0)');
      hg.addColorStop(1, `rgba(228,198,152,${haze})`);
      ctx.fillStyle = hg; ctx.fillRect(0, baseY - 10, w, h - baseY + 10);
    }
  };
  layer(285, 175, 2.3, 210, '#c9b79a', '#eee4cc', 'rgba(252,246,232,0.95)', 0.42);
  layer(355, 130, 8.7, 9999, '#6d5a48', '#96816a', '', 0.22);
  return c;
}

/** Детализированный гиперкар (вид сзади) — белый для игрока и цветные для трафика */
function car(bodyColor = '#f2f5f9', player = true) {
  const [c, ctx] = cv(320, 220);
  // Тень под машиной
  const sg = ctx.createRadialGradient(160, 196, 20, 160, 196, 145);
  sg.addColorStop(0, 'rgba(0,0,0,0.48)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.ellipse(160, 196, 145, 22, 0, 0, 6.2832); ctx.fill();

  // Колёса (широкие, чёрные)
  ctx.fillStyle = '#111317';
  ctx.fillRect(28, 128, 44, 68);
  ctx.fillRect(248, 128, 44, 68);
  ctx.fillStyle = '#252a30';
  ctx.fillRect(33, 134, 34, 56);
  ctx.fillRect(253, 134, 34, 56);

  // Основной кузов
  const bg = ctx.createLinearGradient(50, 60, 270, 190);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.35, bodyColor);
  bg.addColorStop(0.75, '#cfd7e0');
  bg.addColorStop(1, '#9ea9b5');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(66, 76); ctx.lineTo(254, 76);
  ctx.quadraticCurveTo(282, 90, 286, 130);
  ctx.lineTo(292, 182); ctx.quadraticCurveTo(160, 200, 28, 182);
  ctx.lineTo(34, 130); ctx.quadraticCurveTo(38, 90, 66, 76);
  ctx.closePath(); ctx.fill();

  // Плечевые линии и крылья
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.moveTo(44, 122); ctx.lineTo(80, 96); ctx.lineTo(240, 96);
  ctx.lineTo(276, 122); ctx.closePath(); ctx.fill();

  // Стекло двигательного отсека / заднее окно
  const gl = ctx.createLinearGradient(0, 66, 0, 122);
  gl.addColorStop(0, '#101a26'); gl.addColorStop(0.5, '#243448'); gl.addColorStop(1, '#0e1620');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.moveTo(104, 68); ctx.lineTo(216, 68); ctx.lineTo(236, 118); ctx.lineTo(84, 118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.moveTo(108, 70); ctx.lineTo(150, 70); ctx.lineTo(130, 116); ctx.lineTo(92, 116);
  ctx.closePath(); ctx.fill();

  // Спойлер
  ctx.fillStyle = '#1b2026';
  ctx.fillRect(74, 58, 172, 10);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(70, 52, 180, 9);
  ctx.fillStyle = '#15191e';
  ctx.fillRect(82, 62, 10, 16); ctx.fillRect(228, 62, 10, 16);

  // Решётка моторного отсека с ламелями
  ctx.fillStyle = '#12161b';
  ctx.fillRect(120, 120, 80, 42);
  for (let y = 124; y < 160; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? '#343b44' : '#20262d';
    ctx.fillRect(124, y, 72, 3);
  }

  // Полоса задних фонарей (красный LED)
  const lg = ctx.createLinearGradient(0, 164, 0, 180);
  lg.addColorStop(0, '#ff6a62'); lg.addColorStop(0.5, '#ff2a24'); lg.addColorStop(1, '#a81212');
  ctx.fillStyle = lg;
  ctx.fillRect(52, 164, 216, 13);
  ctx.fillStyle = 'rgba(255,210,200,0.65)';
  ctx.fillRect(52, 165, 216, 3);
  // Чёрные вставки по краям фонаря
  ctx.fillStyle = '#151a20';
  ctx.fillRect(66, 166, 8, 9); ctx.fillRect(246, 166, 8, 9);

  // Диффузор и выхлопы
  ctx.fillStyle = '#12151a';
  ctx.beginPath(); ctx.moveTo(60, 180); ctx.lineTo(260, 180); ctx.lineTo(248, 196); ctx.lineTo(72, 196);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c333b';
  for (let x = 92; x <= 228; x += 22) ctx.fillRect(x, 182, 4, 12);
  if (player) {
    ctx.fillStyle = '#68717a';
    ctx.beginPath(); ctx.ellipse(138, 190, 10, 5, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(182, 190, 10, 5, 0, 0, 6.2832); ctx.fill();
  }
  return c;
}


/** Ближний хребет — тёмный силуэт с зубчатыми вершинами (прозрачный фон) */
function ridge(w = 1024, h = 300) {
  const [c, ctx] = cv(w, h);
  const pts = [];
  const step = 22;
  for (let x = -step; x <= w + step; x += step) {
    const a = x / w * 6.2832;
    const n = Math.sin(a * 4 + 1.2) * 0.5 + Math.sin(a * 9 + 3.4) * 0.32 + Math.sin(a * 17 + 0.7) * 0.18;
    const jag = (hash(x * 0.31 + 5) - 0.5) * 0.3;
    pts.push([x, h * 0.55 - h * 0.42 * (0.5 + 0.5 * (n + jag))]);
  }
  ctx.beginPath();
  ctx.moveTo(-step, h);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(w + step, h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, h * 0.1, 0, h);
  g.addColorStop(0, '#7a624c');
  g.addColorStop(0.5, '#4a3a2c');
  g.addColorStop(1, '#2c221a');
  ctx.fillStyle = g; ctx.fill();
  // освещённые грани
  ctx.strokeStyle = 'rgba(255,214,160,0.20)'; ctx.lineWidth = 2;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke();
  }
  return c;
}

/** Валун (прозрачный фон) */
function boulder() {
  const [c, ctx] = cv(96, 72);
  const g = ctx.createLinearGradient(8, 6, 88, 66);
  g.addColorStop(0, '#b99a72'); g.addColorStop(0.5, '#7d6349'); g.addColorStop(1, '#40332a');
  ctx.fillStyle = g;
  ctx.beginPath();
  const n = 9;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.2832;
    const r = 34 * (0.72 + hash(k * 3.7) * 0.5);
    const x = 48 + Math.cos(a) * r, y = 40 + Math.sin(a) * r * 0.72;
    ctx[k ? 'lineTo' : 'moveTo'](x, y);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,226,180,0.35)';
  ctx.beginPath(); ctx.ellipse(36, 26, 14, 8, -0.5, 0, 6.2832); ctx.fill();
  ctx.fillStyle = 'rgba(30,22,16,0.30)';
  ctx.beginPath(); ctx.ellipse(62, 54, 16, 9, 0.4, 0, 6.2832); ctx.fill();
  return c;
}

/** Сухой куст (прозрачный фон) */
function bush() {
  const [c, ctx] = cv(96, 64);
  ctx.strokeStyle = '#6b5a2e'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 1.9;
    const len = 18 + rnd() * 26;
    ctx.beginPath(); ctx.moveTo(48, 62);
    ctx.quadraticCurveTo(48 + Math.cos(a) * len * 0.5, 62 + Math.sin(a) * len * 0.6,
      48 + Math.cos(a) * len, 62 + Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(150,128,58,0.55)';
  for (let i = 0; i < 40; i++) {
    const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2;
    const len = 14 + rnd() * 26;
    ctx.beginPath(); ctx.arc(48 + Math.cos(a) * len, 62 + Math.sin(a) * len, 1.5 + rnd() * 2, 0, 6.2832); ctx.fill();
  }
  return c;
}

/** Дорожный знак поворота (прозрачный фон) */
function sign() {
  const [c, ctx] = cv(96, 150);
  ctx.fillStyle = '#8d9298'; ctx.fillRect(45, 60, 6, 88);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(45, 60, 2, 88);
  ctx.save();
  ctx.translate(48, 40); ctx.rotate(Math.PI / 4);
  const g = ctx.createLinearGradient(-34, -34, 34, 34);
  g.addColorStop(0, '#ffd24a'); g.addColorStop(1, '#e8a812');
  ctx.fillStyle = g; ctx.fillRect(-34, -34, 68, 68);
  ctx.strokeStyle = '#2a2622'; ctx.lineWidth = 4; ctx.strokeRect(-34, -34, 68, 68);
  ctx.restore();
  ctx.strokeStyle = '#2a2622'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(38, 34); ctx.quadraticCurveTo(58, 22, 62, 44); ctx.stroke();
  return c;
}

/** Опору ЛЭП / освещения (прозрачный фон) */
function pole() {
  const [c, ctx] = cv(48, 220);
  const g = ctx.createLinearGradient(18, 0, 30, 0);
  g.addColorStop(0, '#5a4a38'); g.addColorStop(0.5, '#8a7358'); g.addColorStop(1, '#4a3c2c');
  ctx.fillStyle = g; ctx.fillRect(20, 20, 8, 200);
  ctx.fillStyle = '#6b5844'; ctx.fillRect(6, 34, 36, 7);
  ctx.fillStyle = 'rgba(255,220,170,0.30)'; ctx.fillRect(20, 20, 2, 200);
  ctx.strokeStyle = 'rgba(30,24,18,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(8, 40); ctx.lineTo(40, 40); ctx.stroke();
  return c;
}

export function buildAssets() {
  return {
    asphalt: asphalt(),
    grass: grass(),
    rock: rock(),
    concrete: concrete(),
    pine: pine(),
    cloud: cloud(),
    mountains: mountains(),
    ridge: ridge(),
    boulder: boulder(),
    bush: bush(),
    sign: sign(),
    pole: pole(),
    carPlayer: car('#f2f5f9', true),
    carTraffic: ['#d6dbe2', '#26303c', '#305d8a', '#8b929b', '#1b2027', '#b8c2cc']
      .map((col) => car(col, false)),
  };
}
