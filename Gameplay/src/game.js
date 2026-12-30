// APEX DRIVE — новая игра на чистом Canvas 2D (без WebGL и внешних текстур)
import { SEG, ROAD_W, curvatureAt, slopeAt, lateralDrift, heightRel } from './road.js?v=19';

const DRAW = 105;          // число сегментов вперёд (840 м)
const MAX_SPEED = 70;      // ~252 км/ч
const NITRO_SPEED = 86;    // ~310 км/ч
const ACCEL = 19;
const BRAKE = 42;
const DRAG = 0.0032;
const CENTRIFUGAL = 0.55;
const MAX_HEALTH = 3;

export function startGame({ canvas, assets, ui, sound }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const patterns = {
    grass: ctx.createPattern(assets.grass, 'repeat'),
    rock: ctx.createPattern(assets.rock, 'repeat'),
    concrete: ctx.createPattern(assets.concrete, 'repeat'),
  };

  let W = 720, H = 1280, horizonY = 560, focal = 1000, CAM_H = 2.35, CAM_BACK = 4.4;
  let portrait = true;
  let mode = 'menu';
  let last = performance.now();
  let shake = 0, flash = 0, speedLines = 0, heading = 0;
  let cars = [], spawnTimer = 0;
  let rafId = 0;

  const state = {
    s: 0, lat: 0, latVel: 0, speed: 20, speedKmh: 72,
    nitro: 100, nitroActive: false, health: MAX_HEALTH, invuln: 0,
    score: 0, distance: 0, overtakes: 0, maxSpeedKmh: 0, time: 0,
  };
  const keys = { left: false, right: false, brake: false, nitro: false };

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    portrait = H > W;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    horizonY = H * (portrait ? 0.44 : 0.40);
    focal = portrait ? Math.min(H * 1.05, W * 1.5) : H * 0.78;
    CAM_H = portrait ? 2.35 : 2.25;
    CAM_BACK = portrait ? 4.4 : 4.4;
    ui.checkOrientation?.();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  resize();

  // --- Ввод: клавиатура + сенсорные кнопки + наклон ---
  const bind = (action, down, up) => {
    document.querySelectorAll(`[data-action="${action}"]`).forEach((el) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); down(); sound.init?.(); });
      el.addEventListener('pointerup', (e) => { e.preventDefault(); up(); });
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    });
  };
  bind('left', () => { keys.left = true; }, () => { keys.left = false; });
  bind('right', () => { keys.right = true; }, () => { keys.right = false; });
  bind('brake', () => { keys.brake = true; }, () => { keys.brake = false; });
  bind('nitro', () => { keys.nitro = true; }, () => { keys.nitro = false; });
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;
    if (k === 'arrowdown' || k === 's' || k === ' ') keys.brake = true;
    if (k === 'shift' || k === 'arrowup' || k === 'w') keys.nitro = true;
    if (k === 'escape' || k === 'p') ui.togglePause?.();
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
    if (k === 'arrowdown' || k === 's' || k === ' ') keys.brake = false;
    if (k === 'shift' || k === 'arrowup' || k === 'w') keys.nitro = false;
  });

  let tiltSteer = 0;
  window.addEventListener('deviceorientation', (e) => {
    if (!ui.save?.tilt) return;
    tiltSteer = Math.max(-1, Math.min(1, (e.gamma || 0) / 22));
  });

  function reset() {
    state.s = 0; state.lat = 0; state.latVel = 0;
    state.speed = 22; state.speedKmh = 79; state.nitro = 100; state.nitroActive = false;
    state.health = MAX_HEALTH; state.invuln = 0;
    state.score = 0; state.distance = 0; state.overtakes = 0; state.maxSpeedKmh = 0;
    cars = []; spawnTimer = 2.5; shake = 0; flash = 0; heading = 0;
  }

  function startRace() {
    reset();
    mode = 'race';
    sound.init?.(); sound.resume?.();
    ui.showScreen?.('race');
  }
  function pauseRace() { if (mode === 'race') { mode = 'pause'; sound.pause?.(); ui.showScreen?.('pause'); } }
  function resumeRace() { if (mode === 'pause') { mode = 'race'; sound.resume?.(); ui.showScreen?.('race'); } }
  function toMenu() { mode = 'menu'; sound.pause?.(); ui.showScreen?.('menu'); }

  ui.cb.onStart = startRace;
  ui.cb.onPause = pauseRace;
  ui.cb.onResume = resumeRace;
  ui.cb.onMenu = toMenu;
  ui.cb.onRestart = startRace;
  ui.togglePause = () => { if (mode === 'race') pauseRace(); else if (mode === 'pause') resumeRace(); };

  // --- Трафик ---
  const COLORS = ['#d6dbe2', '#26303c', '#305d8a', '#8b929b', '#1b2027', '#b8c2cc'];
  function spawnCar() {
    const lane = rnd() < 0.5 ? -2.05 : 2.05;
    const s = state.s + 220 + rnd() * 160;
    const speed = 22 + rnd() * 26;
    cars.push({ s, lat: lane + (rnd() - 0.5) * 0.5, speed, color: Math.floor(rnd() * COLORS.length), passed: false });
  }
  let rseed = 99123;
  function rnd() { return ((rseed = (rseed * 1664525 + 1013904223) >>> 0) / 4294967296); }

  function updateTraffic(dt) {
    spawnTimer -= dt;
    if (spawnTimer <= 0 && cars.length < 7) {
      spawnCar();
      spawnTimer = 1.6 + rnd() * 2.2;
    }
    for (const c of cars) c.s += c.speed * dt;
    cars = cars.filter((c) => c.s > state.s - 30 && c.s < state.s + 600);
  }

  // --- Физика ---
  function physics(dt) {
    // Автогаз по умолчанию; если выключен — газ держится кнопкой нитро
    const gas = ui.save?.autoGas ? 1 : (keys.nitro ? 1 : 0);
    const brake = keys.brake;
    state.nitroActive = keys.nitro && state.nitro > 0.5 && state.speed > 8;
    let acc = 0;
    if (gas && !brake) acc = ACCEL * (1 - 0.5 * (state.speed / MAX_SPEED));
    if (state.nitroActive) acc += 26;
    if (brake) acc -= BRAKE;
    acc -= DRAG * state.speed * state.speed + (brake ? 0 : 0.25);

    const offRoad = Math.abs(state.lat) > ROAD_W / 2 + 0.35;
    if (offRoad) { acc -= 14; shake = Math.max(shake, 0.35); }
    const maxV = state.nitroActive ? NITRO_SPEED : MAX_SPEED;
    state.speed = Math.max(8, Math.min(offRoad ? 36 : maxV, state.speed + acc * dt));
    state.nitro = Math.max(0, Math.min(100,
      state.nitro + (state.nitroActive ? -26 : 2.2) * dt));
    state.s += state.speed * dt;
    state.distance = state.s / 1000;
    state.speedKmh = Math.round(state.speed * 3.6);
    state.maxSpeedKmh = Math.max(state.maxSpeedKmh, state.speedKmh);
    state.score += state.speed * dt * (state.nitroActive ? 3.2 : 1.8);
    state.time += dt;
    if (state.invuln > 0) state.invuln -= dt;

    // Руль: ◀ влево (−lat), ▶ вправо (+lat); центробежная сила наружу поворота
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + (ui.save?.tilt ? tiltSteer : 0);
    const steerV = Math.max(-1, Math.min(1, steer)) * (7.5 + state.speed * 0.055);
    const curve = curvatureAt(state.s);
    const centrifugal = -curve * state.speed * state.speed * CENTRIFUGAL;
    const targetVel = steerV + centrifugal;
    state.latVel += (targetVel - state.latVel) * Math.min(1, 8 * dt);
    state.lat += state.latVel * dt;
    heading += curve * state.speed * dt;

    // Ограничители / барьеры
    const limit = ROAD_W / 2 + 1.25;
    if (state.lat > limit) { state.lat = limit; crash(0.55); }
    if (state.lat < -limit) { state.lat = -limit; crash(0.55); }

    updateTraffic(dt);
    // Столкновения с трафиком
    for (const c of cars) {
      const ds = c.s - state.s;
      if (!c.passed && ds < -4) {
        c.passed = true;
        state.overtakes++;
        state.score += 120;
        state.nitro = Math.min(100, state.nitro + 7);
        if (Math.abs(c.lat - state.lat) < 3.5) {
          state.score += 90; state.nitro = Math.min(100, state.nitro + 12);
        }
      }
      if (state.invuln <= 0 && Math.abs(ds) < 3.6 && Math.abs(c.lat - state.lat) < 2.1) {
        crash(0.48);
        c.s -= 8;
      }
    }
    sound.update?.(state.speed, 1, state.nitroActive);
    ui.updateHud?.(dt, state);
    if (shake > 0) shake = Math.max(0, shake - dt * 1.6);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
    speedLines += (state.nitroActive ? 1 : 0) * dt;
  }

  function crash(penalty) {
    if (state.invuln > 0) return;
    state.health--;
    state.invuln = 1.3;
    state.speed *= 1 - penalty;
    shake = 1.0; flash = 0.8;
    sound.crash?.();
    ui.flash?.();
    if (state.health <= 0) {
      mode = 'over';
      sound.pause?.();
      ui.showResults?.(state);
    }
  }

  // --- Проекция ---
  function project(ds, drift, h, camLat) {
    const scale = focal / Math.max(0.8, ds);
    return {
      x: W / 2 + scale * (drift - camLat),
      y: horizonY + scale * (CAM_H - h),
      scale,
    };
  }

  function drawBackground() {
    // Небо: закатный градиент
    const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    sky.addColorStop(0, '#a85f42');
    sky.addColorStop(0.42, '#d99a5c');
    sky.addColorStop(0.78, '#f0c48c');
    sky.addColorStop(1, '#f7e0b4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, horizonY + 40);

    // Солнце: диск, свечение и лучи
    const sunX = W * 0.30 - (heading * 30) % (W * 2);
    const sunY = horizonY * 0.42;
    const sg = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, W * 0.30);
    sg.addColorStop(0, 'rgba(255,250,232,0.95)');
    sg.addColorStop(0.10, 'rgba(255,232,180,0.72)');
    sg.addColorStop(0.45, 'rgba(255,196,130,0.26)');
    sg.addColorStop(1, 'rgba(255,180,120,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - W * 0.3, sunY - W * 0.3, W * 0.6, W * 0.6);
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = '#fff2d2';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.2832 + state.time * 0.04;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.05) * W * 0.3, Math.sin(a - 0.05) * W * 0.3);
      ctx.lineTo(Math.cos(a + 0.05) * W * 0.3, Math.sin(a + 0.05) * W * 0.3);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Облака: два слоя с параллаксом
    const cw = W * 0.55, ch = cw * 120 / 256;
    const shift = (heading * W * 0.9) % (W * 2.2);
    for (let i = -1; i < 4; i++) {
      const cx = i * W * 0.72 - shift;
      const cy = horizonY * (0.14 + (i % 2 ? 0.14 : 0.02));
      ctx.globalAlpha = 0.8;
      ctx.drawImage(assets.cloud, cx, cy, cw, ch);
    }
    ctx.globalAlpha = 1;

    // Дальний хребет
    const mw = assets.mountains.width, mh = assets.mountains.height;
    const drawH = horizonY * 0.90;
    const drawW = drawH * (mw / mh);
    const off = ((heading * drawW * 0.28) % drawW + drawW) % drawW;
    for (let x = -off - drawW; x < W + drawW; x += drawW) {
      ctx.drawImage(assets.mountains, x, horizonY - drawH + 18, drawW, drawH);
    }
    // Ближний хребет (тёмный силуэт, сильнее параллакс)
    const rw = assets.ridge.width, rh = assets.ridge.height;
    const rh2 = horizonY * 0.62;
    const rw2 = rh2 * (rw / rh);
    const off2 = ((heading * rw2 * 0.55) % rw2 + rw2) % rw2;
    for (let x = -off2 - rw2; x < W + rw2; x += rw2) {
      ctx.drawImage(assets.ridge, x, horizonY - rh2 + 6, rw2, rh2);
    }
    // Дымка у горизонта
    const hg = ctx.createLinearGradient(0, horizonY - 70, 0, horizonY + 26);
    hg.addColorStop(0, 'rgba(236,204,156,0)');
    hg.addColorStop(1, 'rgba(236,204,156,0.9)');
    ctx.fillStyle = hg; ctx.fillRect(0, horizonY - 70, W, 96);
  }

  function quad(x1, y1, w1, x2, y2, w2, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x1 - w1, y1); ctx.lineTo(x1 + w1, y1);
    ctx.lineTo(x2 + w2, y2); ctx.lineTo(x2 - w2, y2);
    ctx.closePath(); ctx.fill();
  }

  function drawSegment(ds, drift, h, camLat, index, sSeg, driftNext, hNext) {
    const p1 = project(ds, drift, h, camLat);
    const p2 = project(ds + SEG, driftNext, hNext, camLat);
    if (p1.y <= p2.y || p1.y < -40 || p2.y > H + 40) return;

    const w1 = p1.scale * ROAD_W / 2, w2 = p2.scale * ROAD_W / 2;
    const sh1 = p1.scale * 1.15, sh2 = p2.scale * 1.15;
    const stripH = Math.max(1, p1.y - p2.y);
    const fog = Math.min(0.85, Math.max(0, (ds - 180) / 420));
    const near = ds < 520;

    // Грунт слева — луг с текстурой
    const ox = -((((drift - camLat) * p1.scale * 0.4) % 256 + 256) % 256);
    const oy = ((sSeg * 1.4) % 256) - 256;
    ctx.save();
    ctx.translate(ox, oy);
    ctx.fillStyle = patterns.grass;
    ctx.fillRect(-ox - 10, p2.y - oy - 1, W / 2 + 12, stripH + 3);
    ctx.restore();

    // Справа — стена каньона (вдали только скальный грунт)
    const cx1 = p1.x + w1 + sh1, cx2 = p2.x + w2 + sh2;
    if (near && ds > 12) {
      const ch1 = Math.min(p1.scale * (7 + (Math.sin(index * 0.9) * 0.5 + 0.5) * 9), H * 0.40);
      const ch2 = Math.min(p2.scale * (7 + (Math.sin((index + 1) * 0.9) * 0.5 + 0.5) * 9), H * 0.40);
      ctx.fillStyle = patterns.rock;
      ctx.beginPath();
      ctx.moveTo(cx1, p1.y); ctx.lineTo(cx2, p2.y);
      ctx.lineTo(cx2, p2.y - ch2); ctx.lineTo(cx1, p1.y - ch1);
      ctx.closePath(); ctx.fill();
      // неосвещённая часть стены
      ctx.fillStyle = 'rgba(40,26,18,0.32)';
      ctx.fillRect(cx1 + (cx2 - cx1) * 0.35, p2.y - ch2, W, ch2 + stripH + 4);
      // светлая кромка на вершине
      ctx.strokeStyle = 'rgba(255,228,186,0.45)';
      ctx.lineWidth = Math.max(1, p1.scale * 0.09);
      ctx.beginPath(); ctx.moveTo(cx1, p1.y - ch1); ctx.lineTo(cx2, p2.y - ch2); ctx.stroke();
    } else {
      ctx.fillStyle = patterns.rock;
      ctx.fillRect(cx1, p2.y, W, stripH + 2);
    }

    // Обочины
    quad(p1.x, p1.y, w1 + sh1, p2.x, p2.y, w2 + sh2, '#9a8468');
    // Штучная разметка обочины («румбл-стрип»)
    const rumble = (Math.floor(sSeg / SEG) % 2) === 0;
    quad(p1.x, p1.y, w1 + sh1 * 0.5, p2.x, p2.y, w2 + sh2 * 0.5, rumble ? '#e8e2d2' : '#c9503c');

    if (ds > 380) return;

    // Металлический отбойник слева + столбики
    const gx1 = p1.x - w1 - sh1, gx2 = p2.x - w2 - sh2;
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = Math.max(1, p1.scale * 0.14);
    ctx.beginPath();
    ctx.moveTo(gx1 + 2, p1.y - p1.scale * 0.30 + 2); ctx.lineTo(gx2 + 2, p2.y - p2.scale * 0.30 + 2);
    ctx.stroke();
    ctx.strokeStyle = '#cfd6dd';
    ctx.lineWidth = Math.max(1, p1.scale * 0.13);
    ctx.beginPath();
    ctx.moveTo(gx1, p1.y - p1.scale * 0.30); ctx.lineTo(gx2, p2.y - p2.scale * 0.30);
    ctx.stroke();
    if (index % 2 === 0) {
      ctx.strokeStyle = '#8f979e';
      ctx.lineWidth = Math.max(1, p1.scale * 0.10);
      ctx.beginPath();
      ctx.moveTo(gx1, p1.y); ctx.lineTo(gx1, p1.y - p1.scale * 0.62);
      ctx.stroke();
    }

    // Бетонный барьер справа
    const bh1 = p1.scale * 0.95, bh2 = p2.scale * 0.95;
    const bx1 = cx1, bx2 = cx2;
    ctx.fillStyle = patterns.concrete;
    ctx.beginPath();
    ctx.moveTo(bx1, p1.y); ctx.lineTo(bx2, p2.y);
    ctx.lineTo(bx2, p2.y - bh2); ctx.lineTo(bx1, p1.y - bh1);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,74,78,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx1, p1.y - bh1); ctx.lineTo(bx2, p2.y - bh2); ctx.stroke();
    if (index % 2 === 0) {
      ctx.strokeStyle = 'rgba(60,64,68,0.5)';
      ctx.lineWidth = Math.max(1, p1.scale * 0.07);
      ctx.beginPath(); ctx.moveTo(bx1, p1.y - bh1 * 0.5); ctx.lineTo(bx2, p2.y - bh2 * 0.5); ctx.stroke();
    }

    // Сосны слева: тень + дерево
    if (index % 3 === 0 && index < 78 && ds > 8) {
      const sideDist = 9 + (Math.sin(index * 1.7) * 0.5 + 0.5) * 30;
      const tx = p1.x - p1.scale * (sideDist + 2);
      const th = p1.scale * (8 + (index % 4) * 1.4);
      const tw = th * (128 / 256);
      if (th > 4 && th < H * 1.4) {
        // тень на траве (солнце справа)
        ctx.fillStyle = 'rgba(20,14,8,0.30)';
        ctx.beginPath();
        ctx.ellipse(tx + tw * 0.5, p1.y - th * 0.02, tw * 0.9, Math.max(1, th * 0.07), 0, 0, 6.2832);
        ctx.fill();
        ctx.globalAlpha = 1 - fog * 0.7;
        ctx.drawImage(assets.pine, tx - tw / 2, p1.y - th, tw, th);
        ctx.globalAlpha = 1;
      }
    }
    // Валуны и кусты у подножия скалы
    if (index % 5 === 0 && index < 70 && ds > 14) {
      const bx = p1.x + p1.scale * (7 + (index % 3) * 3);
      const bw = p1.scale * (2.4 + (index % 3) * 0.8);
      ctx.globalAlpha = 1 - fog * 0.6;
      ctx.drawImage(assets.boulder, bx - bw / 2, p1.y - bw * 0.62, bw, bw * 0.66);
      ctx.globalAlpha = 1;
    }
    if (index % 7 === 0 && index < 66 && ds > 12) {
      const bx = p1.x - p1.scale * (8 + (index % 4) * 5);
      const bw = p1.scale * (2.2 + (index % 3) * 0.7);
      ctx.globalAlpha = 1 - fog * 0.6;
      ctx.drawImage(assets.bush, bx - bw / 2, p1.y - bw * 0.6, bw, bw * 0.66);
      ctx.globalAlpha = 1;
    }
    // Знак поворота справа
    if (index % 26 === 4 && index < 72 && ds > 20) {
      const sx = p1.x + p1.scale * 8.2;
      const sh = p1.scale * 6.5;
      ctx.globalAlpha = 1 - fog * 0.5;
      ctx.drawImage(assets.sign, sx - sh * 0.3, p1.y - sh, sh * 0.6, sh);
      ctx.globalAlpha = 1;
    }
    // Опоры слева
    if (index % 9 === 0 && index < 70 && ds > 18) {
      const px = p1.x - p1.scale * 12;
      const ph = p1.scale * 11;
      ctx.globalAlpha = 1 - fog * 0.5;
      ctx.drawImage(assets.pole, px - ph * 0.1, p1.y - ph, ph * 0.22, ph);
      ctx.globalAlpha = 1;
    }
  }

  // Асфальт рисуем построчно (классический псевдо-3D растеризатор):
  // текстура с колеями, краевыми линиями и штрихом центра сжимается к горизонту.
  function drawRoad(camS, camLat, drifts, heights) {
    const SLICE = 4;
    const tex = assets.asphalt, TS = 256;
    for (let i = DRAW - 1; i >= 0; i--) {
      const ds1 = i * SEG, ds2 = (i + 1) * SEG;
      const p1 = project(ds1, drifts[i], heights[i], camLat);
      const p2 = project(ds2, drifts[i + 1], heights[i + 1], camLat);
      if (p1.y <= p2.y) continue;
      const stripH = p1.y - p2.y;
      const yTop = Math.max(0, Math.ceil(p2.y));
      const yBot = Math.min(H, Math.floor(p1.y));
      if (yBot < yTop) continue;
      const srcH = Math.min(TS, Math.max(0.6, (TS * SLICE) / Math.max(1, stripH)));
      const w1 = p1.scale * ROAD_W / 2, w2 = p2.scale * ROAD_W / 2;
      for (let y = yTop; y <= yBot; y += SLICE) {
        const t = Math.min(1, Math.max(0, (y - p2.y) / stripH));
        const ds = ds2 - t * SEG;
        const cx = p2.x + t * (p1.x - p2.x);
        const hw = w2 + t * (w1 - w2);
        const v = (((camS + ds) % SEG) + SEG) % SEG / SEG;
        const srcY = v * TS;
        const sh = Math.min(srcH, TS - srcY);
        if (sh <= 0.05) continue;
        ctx.drawImage(tex, 0, srcY, TS, sh, cx - hw, y, hw * 2, SLICE + 0.75);
      }
    }
  }

  function drawTraffic(camS, camLat) {
    // Рисуем машины от дальних к ближним
    const list = cars.filter((c) => c.s > camS + 2 && c.s < camS + DRAW * SEG)
      .sort((a, b) => b.s - a.s);
    for (const c of list) {
      const ds = c.s - camS;
      const drift = lateralDrift(camS, ds);
      const h = heightRel(camS, ds);
      const p = project(ds, drift, h, camLat);
      const scale = p.scale;
      const carW = scale * 2.15;
      const carH = carW * (220 / 320);
      const x = p.x + scale * c.lat - carW / 2;
      const y = p.y - carH + scale * 0.15;
      if (carW < 3 || y > H + 100) continue;
      ctx.globalAlpha = Math.max(0.3, 1 - Math.max(0, (ds - 220) / 620));
      ctx.drawImage(assets.carTraffic[c.color % assets.carTraffic.length], x, y, carW, carH);
      ctx.globalAlpha = 1;
    }
  }

  function render() {
    const camS = state.s - CAM_BACK;
    // Камера едет за машиной: дорога смещается под ней, машина остаётся в центре
    const camLat = lateralDrift(camS, CAM_BACK) + state.lat;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 9 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 7 : 0;
    ctx.save();
    ctx.translate(sx, sy);

    drawBackground();
    // Сегменты от дальних к ближним (painter's algorithm)
    let drift = 0, h = 0;
    const drifts = new Float32Array(DRAW + 1);
    const heights = new Float32Array(DRAW + 1);
    for (let i = 0; i <= DRAW; i++) {
      const ds = i * SEG;
      drifts[i] = lateralDrift(camS, ds);
      heights[i] = heightRel(camS, ds);
    }
    for (let i = DRAW - 1; i >= 0; i--) {
      drawSegment(i * SEG, drifts[i], heights[i], camLat, Math.round((camS + i * SEG) / SEG), camS + i * SEG, drifts[i + 1], heights[i + 1]);
    }
    drawRoad(camS, camLat, drifts, heights);
    drawTraffic(camS, camLat);

    // Машина игрока
    const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const carW = Math.min(W * (portrait ? 0.62 : 0.34), H * 0.42);
    const carH = carW * (220 / 320);
    const carX = W / 2 + steer * carW * 0.06 + (state.latVel * 0.6);
    const carY = H * (portrait ? 0.87 : 0.90) - carH / 2;

    // Пыль из-под колёс на обочине / при заносе
    const offRoadNow = Math.abs(state.lat) > ROAD_W / 2 + 0.3;
    if ((offRoadNow || state.nitroActive) && state.speed > 12) {
      for (let i = 0; i < 3; i++) {
        const t = (state.time * 3 + i * 0.37) % 1;
        const dx = (i - 1) * carW * 0.22 + Math.sin(state.time * 7 + i) * 6;
        const dy = carY + carH * 0.42 + t * carH * 0.5;
        const r = (2 + t * 9) * (carW / 300);
        ctx.fillStyle = offRoadNow ? `rgba(180,150,100,${0.30 * (1 - t)})` : `rgba(150,210,255,${0.22 * (1 - t)})`;
        ctx.beginPath(); ctx.arc(carX + dx, dy, r, 0, 6.2832); ctx.fill();
      }
    }

    // Тень под машиной (солнце справа → тень влево)
    ctx.fillStyle = 'rgba(12,10,8,0.42)';
    ctx.beginPath();
    ctx.ellipse(carX + carW * 0.10, carY + carH * 0.46, carW * 0.52, carH * 0.11, 0, 0, 6.2832);
    ctx.fill();

    ctx.save();
    ctx.translate(carX, carY);
    ctx.rotate(steer * 0.025 + state.latVel * 0.003);
    if (state.invuln > 0 && Math.floor(state.invuln * 10) % 2 === 0) ctx.globalAlpha = 0.55;
    ctx.drawImage(assets.carPlayer, -carW / 2, -carH / 2, carW, carH);
    // Тормозные фонари
    if (keys.brake) {
      ctx.fillStyle = 'rgba(255,60,40,0.55)';
      ctx.fillRect(-carW * 0.30, carH * 0.30, carW * 0.60, carH * 0.06);
      const bg = ctx.createRadialGradient(0, carH * 0.33, 2, 0, carH * 0.33, carW * 0.42);
      bg.addColorStop(0, 'rgba(255,70,50,0.5)'); bg.addColorStop(1, 'rgba(255,70,50,0)');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(0, carH * 0.33, carW * 0.42, 0, 6.2832); ctx.fill();
    }
    ctx.restore();

    // Пламя нитро
    if (state.nitroActive) {
      for (const ex of [-carW * 0.10, carW * 0.10]) {
        const fl = carH * (0.12 + Math.random() * 0.10);
        const fg = ctx.createLinearGradient(carX + ex, carY + carH * 0.42, carX + ex, carY + carH * 0.42 + fl);
        fg.addColorStop(0, 'rgba(180,235,255,0.95)');
        fg.addColorStop(0.4, 'rgba(70,180,255,0.8)');
        fg.addColorStop(1, 'rgba(60,120,255,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(carX + ex - carW * 0.03, carY + carH * 0.42);
        ctx.lineTo(carX + ex + carW * 0.03, carY + carH * 0.42);
        ctx.lineTo(carX + ex, carY + carH * 0.42 + fl);
        ctx.closePath(); ctx.fill();
      }
    }

    // Размытие движения по краям при высокой скорости
    const blur = Math.max(0, (state.speedKmh - 130) / 180) + (state.nitroActive ? 0.35 : 0);
    if (blur > 0.02) {
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.22, blur * 0.16)})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        const y = (i * 97 + state.time * 180) % H;
        const x = side < 0 ? Math.random() * W * 0.16 : W - Math.random() * W * 0.16;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * 20, y + 45 + blur * 50); ctx.stroke();
      }
    }
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,60,40,${flash * 0.28})`;
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }
    // Виньетка
    const vg = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(10,6,4,0.32)');
    ctx.fillStyle = vg;
    ctx.fillRect(-20, -20, W + 40, H + 40);
    // Тёплый градиент заката поверх кадра
    ctx.fillStyle = 'rgba(255,170,90,0.06)';
    ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.restore();
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    state.time += dt;
    ui.tickRotate?.(dt);
    if (mode === 'race') physics(dt);
    else if (mode === 'menu') {
      state.s += 30 * dt;
      state.speed = 30; state.speedKmh = 108;
      state.lat += (0 - state.lat) * Math.min(1, 2 * dt);
      heading += curvatureAt(state.s) * state.speed * dt;
      updateTraffic(dt);
    }
    render();
  }
  reset();
  ui.showScreen?.('menu');
  rafId = requestAnimationFrame(frame);
  return { startRace, pauseRace, resumeRace, toMenu, stop: () => cancelAnimationFrame(rafId), _keys: keys, _state: state };
}
