// Процедурные текстуры и спрайты для 2D-режима (без WebGL)
function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

let seed = 424242;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

/** Асфальт с зерном, колейными полосами, краевыми и пунктирной линиями */
export function createAsphaltTex(markings = true) {
  const [c, ctx] = cv(256, 512);
  ctx.fillStyle = '#393d43';
  ctx.fillRect(0, 0, 256, 512);

  const img = ctx.getImageData(0, 0, 256, 512);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 34;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Тёмные колеи по центрам полос
  for (const cx of [64, 192]) {
    const g = ctx.createLinearGradient(cx - 22, 0, cx + 22, 0);
    g.addColorStop(0, 'rgba(8,10,12,0)');
    g.addColorStop(0.35, 'rgba(8,10,12,0.22)');
    g.addColorStop(0.65, 'rgba(8,10,12,0.22)');
    g.addColorStop(1, 'rgba(8,10,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 22, 0, 44, 512);
  }

  if (markings) {
    ctx.fillStyle = 'rgba(245,247,250,0.92)';
    ctx.fillRect(4, 0, 5, 512);
    ctx.fillRect(247, 0, 5, 512);
    for (let y = 0; y < 512; y += 256) ctx.fillRect(126, y + 26, 5, 112);
  }
  return c;
}

/** Трава и горный склон */
export function createGrassTex() {
  const [c, ctx] = cv(256, 256);
  ctx.fillStyle = '#475b37';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 48;
    d[i] = Math.max(0, Math.min(255, d[i] + n * 0.9));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.65));
  }
  ctx.putImageData(img, 0, 0);
  // Травинки и сухие участки
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 256, y = rnd() * 256;
    ctx.strokeStyle = rnd() < 0.3 ? 'rgba(150,138,84,0.35)' : 'rgba(96,132,64,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rnd() - 0.5) * 4, y + 3 + rnd() * 4); ctx.stroke();
  }
  return c;
}

/** Скальная порода со слоями и трещинами */
export function createRockTex() {
  const [c, ctx] = cv(256, 256);
  ctx.fillStyle = '#7a766b';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    const strata = Math.sin(y * 0.09) * 10 + Math.sin(y * 0.31) * 6;
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const n = (rnd() - 0.5) * 42 + strata;
      d[i] = Math.max(0, Math.min(255, d[i] + n));
      d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.96));
      d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.88));
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(38,36,32,0.35)';
  for (let i = 0; i < 26; i++) {
    ctx.lineWidth = 0.8 + rnd() * 1.6;
    const x = rnd() * 256, y = rnd() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 50, y + 12 + rnd() * 30);
    ctx.stroke();
  }
  return c;
}

/** Бетонный барьер сought швами */
export function createConcreteTex() {
  const [c, ctx] = cv(128, 128);
  ctx.fillStyle = '#b9bcba';
  ctx.fillRect(0, 0, 128, 128);
  const img = ctx.getImageData(0, 0, 128, 128);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 24;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(70,72,70,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(128, 0); ctx.stroke();
  ctx.fillStyle = 'rgba(70,72,70,0.35)';
  ctx.fillRect(10, 24, 4, 8); ctx.fillRect(100, 84, 4, 8);
  return c;
}

/** Мягкое объёмное облако */
export function createCloudSprite() {
  const [c, ctx] = cv(320, 120);
  const puffs = [
    [90, 76, 62], [140, 58, 72], [200, 66, 58], [245, 80, 45], [55, 86, 40],
  ];
  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.55, 'rgba(250,252,255,0.55)');
    g.addColorStop(1, 'rgba(240,248,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  return c;
}

/** Детализированная сосна с ярусами хвои и стволом */
export function createPineSprite() {
  const [c, ctx] = cv(160, 300);
  // Ствол
  const trunk = ctx.createLinearGradient(70, 0, 90, 0);
  trunk.addColorStop(0, '#3a2a1c'); trunk.addColorStop(0.5, '#5a4028'); trunk.addColorStop(1, '#2b1f15');
  ctx.fillStyle = trunk;
  ctx.fillRect(74, 220, 12, 80);
  // Ярусы хвои снизу вверх
  const tiers = [
    { y: 260, w: 72, h: 95, c1: '#1c3a1c', c2: '#2f5729' },
    { y: 205, w: 60, h: 90, c1: '#204120', c2: '#35612d' },
    { y: 150, w: 46, h: 85, c1: '#244a24', c2: '#3c6c32' },
    { y: 95, w: 32, h: 75, c1: '#2b5328', c2: '#457838' },
  ];
  for (const t of tiers) {
    const g = ctx.createLinearGradient(80 - t.w, 0, 80 + t.w, 0);
    g.addColorStop(0, t.c1); g.addColorStop(0.48, t.c2); g.addColorStop(1, '#142a14');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(80, t.y - t.h);
    ctx.lineTo(80 - t.w, t.y);
    ctx.quadraticCurveTo(80, t.y - 12, 80 + t.w, t.y);
    ctx.closePath(); ctx.fill();
    // Игольчатые штрихи
    ctx.strokeStyle = 'rgba(120,165,85,0.28)';
    ctx.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(80 + i * 4, t.y - t.h + 18);
      ctx.lineTo(80 + i * (t.w / 4), t.y - 4);
      ctx.stroke();
    }
  }
  return c;
}

/** Реалистичный вид гиперкара сзади (перламутровый белый или другой цвет) */
export function createCarRearSprite(color = '#f0f3f7', player = true) {
  const [c, ctx] = cv(512, 290);
  const cx = 256;

  // Контактная тень
  const sh = ctx.createRadialGradient(cx, 246, 20, cx, 246, 230);
  sh.addColorStop(0, 'rgba(0,0,0,0.5)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath(); ctx.ellipse(cx, 246, 230, 36, 0, 0, 6.283); ctx.fill();

  // Широкие колёса
  for (const side of [-1, 1]) {
    const x = cx + side * 192;
    ctx.fillStyle = '#101215';
    ctx.beginPath(); ctx.roundRect(x - 36, 152, 72, 92, 12); ctx.fill();
    ctx.fillStyle = '#2b3038';
    ctx.beginPath(); ctx.roundRect(x - 22, 168, 44, 58, 8); ctx.fill();
    ctx.strokeStyle = '#6e7782'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(x - 18, 178 + i * 14); ctx.lineTo(x + 18, 178 + i * 14); ctx.stroke();
    }
  }

  // Нижний чёрный диффузор
  ctx.fillStyle = '#15181d';
  ctx.beginPath();
  ctx.moveTo(64, 210); ctx.lineTo(448, 210); ctx.lineTo(420, 246); ctx.lineTo(92, 246);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#262b32';
  for (let i = -3; i <= 3; i++) ctx.fillRect(cx + i * 34 - 3, 218, 6, 26);
  // Выхлоп
  const ex = ctx.createLinearGradient(0, 222, 0, 238);
  ex.addColorStop(0, '#d7dde5'); ex.addColorStop(1, '#555d68');
  ctx.fillStyle = ex;
  ctx.beginPath(); ctx.ellipse(cx, 230, 18, 8, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#181b1f';
  ctx.beginPath(); ctx.ellipse(cx, 230, 11, 4, 0, 0, 6.283); ctx.fill();

  // Кузов (широкие задние крылья + сужающаяся крыша)
  const body = ctx.createLinearGradient(0, 40, 0, 225);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.35, color);
  body.addColorStop(0.75, color);
  body.addColorStop(1, '#9ea8b3');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(52, 218);
  ctx.lineTo(46, 130);
  ctx.quadraticCurveTo(56, 96, 122, 76);
  ctx.lineTo(176, 42);
  ctx.quadraticCurveTo(256, 24, 336, 42);
  ctx.lineTo(390, 76);
  ctx.quadraticCurveTo(456, 96, 466, 130);
  ctx.lineTo(460, 218);
  ctx.quadraticCurveTo(256, 236, 52, 218);
  ctx.closePath(); ctx.fill();

  // Боковые тени и блики кузова
  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(cx + side * 100, 0, cx + side * 210, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(20,30,45,0.24)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx + side * 100, 80);
    ctx.lineTo(cx + side * 210, 110);
    ctx.lineTo(cx + side * 210, 214);
    ctx.lineTo(cx + side * 100, 214);
    ctx.closePath(); ctx.fill();
  }

  // Заднее стекло / кабина
  const glass = ctx.createLinearGradient(0, 42, 0, 112);
  glass.addColorStop(0, '#324658'); glass.addColorStop(0.4, '#131e2a'); glass.addColorStop(1, '#0b121b');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(180, 46);
  ctx.quadraticCurveTo(256, 30, 332, 46);
  ctx.lineTo(356, 106);
  ctx.quadraticCurveTo(256, 122, 156, 106);
  ctx.closePath(); ctx.fill();
  // Блик на стекле
  ctx.fillStyle = 'rgba(210,235,255,0.16)';
  ctx.beginPath(); ctx.moveTo(190, 50); ctx.lineTo(250, 42); ctx.lineTo(225, 105); ctx.lineTo(165, 102); ctx.closePath(); ctx.fill();

  if (player) {
    // Чёрная крышка моторного отсека с ламелями
    ctx.fillStyle = '#181c22';
    ctx.beginPath();
    ctx.moveTo(190, 112); ctx.lineTo(322, 112); ctx.lineTo(338, 166); ctx.lineTo(174, 166);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3d454f'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const y = 120 + i * 8;
      ctx.beginPath(); ctx.moveTo(184 - i * 2, y); ctx.lineTo(328 + i * 2, y); ctx.stroke();
    }
    // Белые гребни по бокам мотора
    ctx.fillStyle = '#e9eef4';
    ctx.beginPath(); ctx.moveTo(164, 110); ctx.lineTo(180, 110); ctx.lineTo(170, 166); ctx.lineTo(154, 166); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(348, 110); ctx.lineTo(332, 110); ctx.lineTo(342, 166); ctx.lineTo(358, 166); ctx.closePath(); ctx.fill();

    // Активный спойлер
    ctx.fillStyle = '#1c2026';
    ctx.fillRect(58, 106, 396, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(58, 106, 396, 2);
    // Стойки спойлера
    ctx.fillStyle = '#16191e';
    ctx.fillRect(116, 112, 10, 18);
    ctx.fillRect(386, 112, 10, 18);
  }

  // Сквозная красная LED-полоса стоп-сигналов
  ctx.save();
  ctx.shadowColor = '#ff2028'; ctx.shadowBlur = 16;
  const led = ctx.createLinearGradient(60, 0, 452, 0);
  led.addColorStop(0, '#ff3038'); led.addColorStop(0.5, '#ff5a52'); led.addColorStop(1, '#ff3038');
  ctx.fillStyle = led;
  ctx.beginPath();
  ctx.moveTo(78, 178); ctx.lineTo(434, 178); ctx.lineTo(424, 188); ctx.lineTo(88, 188);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Нижняя кромка багажника и боковые воздуховоды
  ctx.fillStyle = 'rgba(15,18,22,0.85)';
  ctx.beginPath(); ctx.moveTo(78, 194); ctx.lineTo(434, 194); ctx.lineTo(420, 210); ctx.lineTo(92, 210); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e6ebf1';
  ctx.fillRect(76, 190, 24, 16); ctx.fillRect(412, 190, 24, 16);

  return c;
}

/** Нейтральная детализация (шероховатость/трава/порода) для 3D-рельефа */
export function createDetailTex() {
  const [c, ctx] = cv(256, 256);
  ctx.fillStyle = '#e6e6e6';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let y = 0; y < 256; y++) {
    const strata = Math.sin(y * 0.14) * 10 + Math.sin(y * 0.43) * 5;
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const n = (rnd() - 0.5) * 48 + strata;
      const v = Math.max(150, Math.min(255, 230 + n));
      d[i] = v; d[i + 1] = v; d[i + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);
  // Мелкие штрихи травы и трещины породы
  for (let i = 0; i < 300; i++) {
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(110,110,110,0.35)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    const x = rnd() * 256, y = rnd() * 256;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 8, y + 3 + rnd() * 8);
    ctx.stroke();
  }
  return c;
}
