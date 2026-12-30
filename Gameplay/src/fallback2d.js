// Резервный 2D-режим (текстурированная псевдо-3D дорога) для браузеров без WebGL
// Физика, трасса, трафик и HUD те же, что в 3D-версии
import { ROAD, PHYSICS } from './config.js';
import { sampleRoad, curvatureAt, laneCenter, terrainHeight } from './road.js';
import {
  createAsphaltTex, createGrassTex, createRockTex, createConcreteTex,
  createCloudSprite, createPineSprite, createCarRearSprite,
} from './textures2d.js';

const PALETTE = ['#d6dbe2', '#26303c', '#305d8a', '#8b929b', '#1b2027', '#b8c2cc'];

export function startFallback({ canvas, ui, input, sound }) {
  const ctx = canvas.getContext('2d');
  let W = 720, H = 1280, dpr = 1;
  let mode = 'menu';
  const state = {
    s: 0, lateral: laneCenter(0), lateralVel: 0, speed: 22, speedKmh: 79.2,
    nitro: 100, health: PHYSICS.maxHealth, invuln: 0,
    score: 0, distance: 0, overtakes: 0, maxSpeedKmh: 0,
    gear: 1, rpm: 0, nitroActive: false, speedAlpha: 0, time: 0,
  };
  let cars = [];
  let spawnTimer = 0;
  let shake = 0;

  // Текстуры и спрайты создаются один раз
  const asphaltTex = createAsphaltTex(false);
  const grassTex = createGrassTex();
  const rockTex = createRockTex();
  const concreteTex = createConcreteTex();
  const cloudSprite = createCloudSprite();
  const pineSprite = createPineSprite();
  const grassPat = ctx.createPattern(grassTex, 'repeat');
  const rockPat = ctx.createPattern(rockTex, 'repeat');
  const concretePat = ctx.createPattern(concreteTex, 'repeat');
  const playerSprite = createCarRearSprite('#f2f5f9', true);
  const trafficSprites = PALETTE.map((c) => createCarRearSprite(c, false));

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ui.checkOrientation();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  resize();

  function reset() {
    state.s = 0;
    state.lateral = laneCenter(0);
    state.lateralVel = 0;
    state.speed = 22;
    state.speedKmh = 79.2;
    state.nitro = 100;
    state.health = PHYSICS.maxHealth;
    state.invuln = 0;
    state.score = 0;
    state.distance = 0;
    state.overtakes = 0;
    state.maxSpeedKmh = 0;
    state.nitroActive = false;
    cars = [];
    spawnTimer = 0;
    for (let i = 0; i < 4; i++) spawn(120 + i * 110 + Math.random() * 40, 80);
  }

  function spawn(s, minGap = 170) {
    if (cars.length >= 8) return;
    const lane = Math.random() < 0.5 ? 0 : 1;
    const slow = Math.random() < 0.3;
    cars.push({
      s: Math.max(s, state.s + minGap), lane,
      lateral: laneCenter(lane), targetLateral: laneCenter(lane),
      baseSpeed: slow ? 23 + Math.random() * 8 : 33 + Math.random() * 15,
      speed: 30, laneTimer: 7 + Math.random() * 9,
      nearMissed: false, overtaken: false, hitCooldown: 0,
      sprite: trafficSprites[Math.floor(Math.random() * trafficSprites.length)],
    });
  }

  function updateTraffic(dt) {
    spawnTimer += dt;
    if (spawnTimer > 1.7) {
      spawnTimer = 0;
      if (Math.random() < 0.85) spawn(state.s + 460 + Math.random() * 180);
    }
    for (const c of cars) {
      if (c.s < state.s - 90) { c.dead = true; continue; }
      if (c.hitCooldown > 0) c.hitCooldown -= dt;
      c.laneTimer -= dt;
      if (c.laneTimer <= 0) {
        c.laneTimer = 8 + Math.random() * 11;
        const next = 1 - c.lane;
        if (!cars.some((o) => o !== c && !o.dead && o.lane === next && Math.abs(o.s - c.s) < 36)) {
          c.lane = next;
          c.targetLateral = laneCenter(next);
        }
      }
      const diff = c.targetLateral - c.lateral;
      c.lateral += Math.sign(diff) * Math.min(Math.abs(diff), 2 * dt);
      let desired = c.baseSpeed;
      for (const o of cars) {
        if (o === c || o.dead) continue;
        const gap = o.s - c.s;
        if (gap > 0 && gap < 48 && Math.abs(o.lateral - c.lateral) < 2.6 && o.speed < desired) {
          desired = Math.max(10, o.speed - 3);
        }
      }
      c.speed += Math.sign(desired - c.speed) * Math.min(Math.abs(desired - c.speed), 8 * dt);
      c.s += c.speed * dt;
    }
    cars = cars.filter((c) => !c.dead);
  }

  function physics(dt, demo = false) {
    const steer = demo ? Math.sin(state.time * 0.4) * 0.18 : input.steer;
    const gas = demo ? 1 : (ui.save.autoGas ? 1 : input.gas);
    const brake = demo ? 0 : input.brake;
    state.nitroActive = !demo && input.nitro && state.nitro > 0.5 && state.speed > 8;

    let acc = 0;
    if (gas && !brake) acc = PHYSICS.accel * (1 - 0.52 * (state.speed / PHYSICS.maxSpeed));
    if (state.nitroActive) acc += PHYSICS.nitroPower;
    if (brake) acc -= PHYSICS.brake;
    acc -= PHYSICS.drag * state.speed * state.speed + (brake ? 0 : PHYSICS.coastDrag * 0.35);
    const maxV = state.nitroActive ? PHYSICS.nitroMaxSpeed : PHYSICS.maxSpeed;
    state.speed = Math.max(0, Math.min(maxV, state.speed + acc * dt));
    if (state.nitroActive) state.nitro = Math.max(0, state.nitro - PHYSICS.nitroDrain * dt);
    else state.nitro = Math.min(100, state.nitro + PHYSICS.nitroRegen * dt);

    const curv = curvatureAt(state.s);
    const offRoad = Math.abs(state.lateral) > ROAD.halfWidth - 0.25;
    if (offRoad) state.speed = Math.max(0, Math.min(PHYSICS.offRoadMaxSpeed, state.speed - PHYSICS.offRoadDrag * dt));
    const centrifugal = curv * state.speed * state.speed * PHYSICS.centrifugal;
    const targetLat = steer * PHYSICS.steerRate * (0.35 + 0.65 * Math.min(1, state.speed / 24)) + centrifugal;
    state.lateralVel += (targetLat - state.lateralVel) * Math.min(1, PHYSICS.steerSmooth * dt);
    state.lateral += state.lateralVel * dt;
    const limit = ROAD.halfWidth + ROAD.shoulder - 0.3;
    if (Math.abs(state.lateral) > limit) {
      state.lateral = Math.sign(state.lateral) * limit;
      state.lateralVel *= -0.25;
    }
    const ds = state.speed * dt;
    state.s += ds;
    state.distance = state.s;
    state.score += ds * (state.nitroActive ? 1.5 : 0.9);
    if (state.invuln > 0) state.invuln -= dt;

    const kmh = state.speed * 3.6;
    state.speedKmh = kmh;
    state.maxSpeedKmh = Math.max(state.maxSpeedKmh, kmh);
    const gears = [0, 52, 96, 140, 185, 230, 330];
    let gear = 1;
    while (gear < gears.length - 1 && kmh > gears[gear]) gear++;
    state.gear = gear;
    state.rpm = Math.max(0.12, Math.min(1, (kmh - gears[gear - 1]) / (gears[gear] - gears[gear - 1])));
    state.speedAlpha = Math.max(0, Math.min(0.7, (kmh - 155) / 190 + (state.nitroActive ? 0.22 : 0)));

    updateTraffic(dt);
    if (demo) return;

    for (const c of cars) {
      const dsCar = c.s - state.s;
      const dl = Math.abs(c.lateral - state.lateral);
      if (Math.abs(dsCar) < 4.4 && dl < 1.85 && c.hitCooldown <= 0 && state.invuln <= 0) {
        c.hitCooldown = 1.5;
        state.health -= 1;
        state.speed *= PHYSICS.crashPenalty;
        state.lateral += Math.sign(state.lateral - c.lateral || 1) * 0.9;
        state.invuln = 1.5;
        shake = 0.8;
        sound.crash();
        ui.flash();
        ui.toast('СТОЛКНОВЕНИЕ', true);
        navigator.vibrate?.(120);
        if (state.health <= 0) endRace('crash');
      } else if (!c.nearMissed && Math.abs(dsCar) < 5.5 && dl >= 1.85 && dl < 3.6 && state.speed > c.speed + 5) {
        c.nearMissed = true;
        state.nitro = Math.min(100, state.nitro + PHYSICS.nitroNearMiss);
        state.score += 400;
        ui.toast('ВПРИТЫК  +400');
        sound.beep(980, 0.1);
        navigator.vibrate?.(25);
      } else if (!c.overtaken && dsCar < -3.5) {
        c.overtaken = true;
        state.overtakes += 1;
        if (!c.nearMissed) {
          state.score += 200;
          state.nitro = Math.min(100, state.nitro + PHYSICS.nitroOvertake);
          ui.toast('ОБГОН  +200');
          sound.beep(740, 0.08);
        }
      }
    }
  }

  function startRace() {
    sound.init(); sound.resume();
    reset(); mode = 'race';
    ui.showScreen('race');
    sound.beep(620, 0.12);
  }
  function pauseRace() {
    if (mode !== 'race') return;
    mode = 'pause'; sound.pause(); ui.showScreen('pause');
  }
  function resumeRace() {
    if (mode !== 'pause') return;
    mode = 'race'; sound.resume(); ui.showScreen('race');
  }
  function toMenu() {
    mode = 'menu'; reset(); sound.resume(); ui.showScreen('menu');
  }
  function endRace(reason) {
    mode = 'results'; sound.pause();
    ui.setDistMarker(null, 0);
    ui.showResults({ ...state, reason });
  }

  ui.cb.onStart = startRace;
  ui.cb.onPause = pauseRace;
  ui.cb.onResume = resumeRace;
  ui.cb.onMenu = toMenu;
  ui.cb.onQualityChange = () => {};
  input.onPause = () => {
    if (mode === 'race') pauseRace();
    else if (mode === 'pause') resumeRace();
  };
  input.sensitivity = ui.save.sensitivity;
  sound.setMuted(!ui.save.sound);

  // ----- Проекция и текстурированная отрисовка -----
  const BEHIND = 4.4;
  const CAM_H = 2.35;
  const base = {};
  const p = {};
  const horizon = () => H * 0.48;
  const focal = () => Math.min(H * 1.15, W * 1.45);

  const proj = (s, lateral = 0, height = 0) => {
    sampleRoad(s, p);
    const dx = p.x + p.rx * lateral - base.x;
    const dy = p.y + height - base.y;
    const dz = p.z + p.rz * lateral - base.z;
    const camZ = dx * base.fx + dz * base.fz;
    const camX = dx * base.rx + dz * base.rz;
    const depth = camZ + BEHIND;
    const scale = focal() / Math.max(1.2, depth);
    return {
      x: W * 0.5 + (camX - state.lateral + 0.35) * scale,
      y: horizon() - (dy - CAM_H) * scale,
      scale, depth, camZ,
    };
  };

  function quad(x1, y1, x2, y2, x3, y3, x4, y4, style, alpha = 1) {
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawSky() {
    const hy = horizon();
    const sky = ctx.createLinearGradient(0, 0, 0, hy + 60);
    sky.addColorStop(0, '#2669bd');
    sky.addColorStop(0.5, '#6fb3e4');
    sky.addColorStop(1, '#c9e5f6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, hy + 80);

    // Солнечное свечение
    const sun = ctx.createRadialGradient(W * 0.72, hy * 0.45, 4, W * 0.72, hy * 0.45, W * 0.35);
    sun.addColorStop(0, 'rgba(255,252,235,0.75)');
    sun.addColorStop(0.3, 'rgba(255,246,215,0.22)');
    sun.addColorStop(1, 'rgba(255,246,215,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, W, hy + 60);

    // Объёмные облака
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 380 - state.s * 0.18) % (W + 500) + W + 500) % (W + 500) - 250;
      const cy = hy * (0.20 + (i % 3) * 0.15);
      const cw = 240 + (i % 3) * 70;
      ctx.globalAlpha = 0.55;
      ctx.drawImage(cloudSprite, cx, cy, cw, cw * 0.36);
    }
    ctx.globalAlpha = 1;

    // Горные хребты со снежными вершинами и гранями
    const shift = -(base.heading * 160) % 360;
    const layers = [
      { y: hy + 6, amp: 0.21, step: 150, seed: 1.3, top: '#f2f7fb', mid: '#b7cede', bot: '#8fa9bd' },
      { y: hy + 18, amp: 0.13, step: 110, seed: 4.7, top: '#8e9fae', mid: '#64788a', bot: '#4d5f70' },
    ];
    for (const L of layers) {
      const peaks = [];
      for (let x = -400; x <= W + 500; x += L.step) {
        const k = Math.floor((x - shift) / L.step);
        const h = (0.55 + 0.45 * Math.abs(Math.sin(k * 1.7 + L.seed))) * H * L.amp;
        peaks.push({ x: x + shift, y: L.y - h, h, k });
      }
      const poly = () => {
        ctx.beginPath();
        ctx.moveTo(-20, L.y + 30);
        for (const pk of peaks) {
          const j1 = 0.22 + 0.18 * Math.abs(Math.sin(pk.k * 3.3 + L.seed));
          ctx.lineTo(pk.x - L.step * j1, pk.y + pk.h * (0.30 + 0.22 * Math.abs(Math.sin(pk.k * 5.1))));
          ctx.lineTo(pk.x - L.step * 0.10, pk.y + pk.h * 0.08);
          ctx.lineTo(pk.x, pk.y);
          ctx.lineTo(pk.x + L.step * 0.14, pk.y + pk.h * (0.14 + 0.14 * Math.abs(Math.cos(pk.k * 2.9))));
        }
        ctx.lineTo(W + 20, L.y + 30);
        ctx.closePath();
      };
      const g = ctx.createLinearGradient(0, L.y - H * L.amp, 0, L.y + 25);
      g.addColorStop(0, L.top); g.addColorStop(0.45, L.mid); g.addColorStop(1, L.bot);
      ctx.fillStyle = g;
      poly(); ctx.fill();

      // Теневые грани вершин
      ctx.fillStyle = 'rgba(30,50,75,0.10)';
      for (const pk of peaks) {
        ctx.beginPath();
        ctx.moveTo(pk.x, pk.y);
        ctx.lineTo(pk.x + L.step * 0.38, pk.y + pk.h * 0.55);
        ctx.lineTo(pk.x + L.step * 0.05, L.y + 20);
        ctx.closePath(); ctx.fill();
      }
      // Снежные шапки
      if (L.amp > 0.15) {
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        for (const pk of peaks) {
          if (pk.h < H * 0.12) continue;
          ctx.beginPath();
          ctx.moveTo(pk.x, pk.y);
          ctx.lineTo(pk.x - pk.h * 0.18, pk.y + pk.h * 0.28);
          ctx.lineTo(pk.x - pk.h * 0.04, pk.y + pk.h * 0.20);
          ctx.lineTo(pk.x + pk.h * 0.10, pk.y + pk.h * 0.32);
          ctx.lineTo(pk.x + pk.h * 0.20, pk.y + pk.h * 0.25);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    // Подложка рельефа (на случай просветов)
    const ground = ctx.createLinearGradient(0, hy, 0, H);
    ground.addColorStop(0, '#586b46');
    ground.addColorStop(1, '#36462d');
    ctx.fillStyle = ground;
    ctx.fillRect(0, hy, W, H - hy);
  }

  function drawRoad() {
    const step = 5, count = 68;
    const strips = [];
    for (let i = -1; i <= count; i++) {
      const s = state.s + i * step;
      const near = proj(s - step, 0);
      const far = proj(s, 0);
      if (far.depth < 1.2 || near.camZ < -step - 2 || far.camZ > 350) continue;
      if (far.y > near.y + 3) continue;
      strips.push({ s, near, far });
    }
    // Рисуем от дальнего к ближнему
    strips.reverse();

    for (const st of strips) {
      const { s, near, far } = st;
      const hw = ROAD.halfWidth, sh = ROAD.shoulder;
      const lxN = near.x - hw * near.scale, rxN = near.x + hw * near.scale;
      const lxF = far.x - hw * far.scale, rxF = far.x + hw * far.scale;
      const slN = near.x - (hw + sh) * near.scale, srN = near.x + (hw + sh) * near.scale;
      const slF = far.x - (hw + sh) * far.scale, srF = far.x + (hw + sh) * far.scale;
      const fog = Math.max(0, Math.min(0.55, (far.camZ - 90) / 420));

      // Текстурированный левый склон и правая скала
      quad(0, near.y, slN, near.y, slF, far.y, 0, far.y, grassPat, 1 - fog * 0.6);
      quad(srN, near.y, W, near.y, W, far.y, srF, far.y, rockPat, 1 - fog * 0.6);
      // Гравийные обочины
      quad(slN, near.y, lxN, near.y, lxF, far.y, slF, far.y, rockPat);
      quad(rxN, near.y, srN, near.y, srF, far.y, rxF, far.y, rockPat);

      // Текстурированный асфальт ( вертикальная полоса текстуры по s)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lxN, near.y); ctx.lineTo(rxN, near.y);
      ctx.lineTo(rxF, far.y); ctx.lineTo(lxF, far.y);
      ctx.closePath(); ctx.clip();
      const v0 = (((s - step) / 20) % 1 + 1) % 1 * asphaltTex.height;
      const v1 = v0 + (step / 20) * asphaltTex.height;
      const minX = Math.min(lxN, lxF), maxX = Math.max(rxN, rxF);
      const topY = far.y, botY = near.y;
      if (v1 <= asphaltTex.height) {
        ctx.drawImage(asphaltTex, 0, v0, asphaltTex.width, v1 - v0, minX, topY, maxX - minX, botY - topY);
      } else {
        const h1 = asphaltTex.height - v0;
        ctx.drawImage(asphaltTex, 0, v0, asphaltTex.width, h1, minX, topY, maxX - minX, (botY - topY) * (h1 / (v1 - v0)));
        ctx.drawImage(asphaltTex, 0, 0, asphaltTex.width, v1 - asphaltTex.height, minX,
          topY + (botY - topY) * (h1 / (v1 - v0)), maxX - minX, (botY - topY) * (1 - h1 / (v1 - v0)));
      }
      // Дымка глубины на полотне
      if (fog > 0) {
        ctx.fillStyle = `rgba(190,216,236,${fog * 0.55})`;
        ctx.fillRect(minX, topY, maxX - minX, botY - topY);
      }
      ctx.restore();

      // Чёткие белые краевые линии
      ctx.strokeStyle = `rgba(245,247,250,${0.92 - fog * 0.6})`;
      ctx.lineWidth = Math.max(1, near.scale * 0.09);
      for (const [a, b] of [[lxN, lxF], [rxN, rxF]]) {
        ctx.beginPath(); ctx.moveTo(a, near.y); ctx.lineTo(b, far.y); ctx.stroke();
      }
      // Пунктирная разделительная линия
      if (Math.floor(s / 10) % 2 === 0) {
        ctx.strokeStyle = `rgba(245,247,250,${0.88 - fog * 0.6})`;
        ctx.lineWidth = Math.max(1, near.scale * 0.07);
        ctx.beginPath(); ctx.moveTo(near.x, near.y); ctx.lineTo(far.x, far.y); ctx.stroke();
      }

      // Бетонный барьер справа
      const bh = 0.92;
      const byN = near.y - bh * near.scale;
      const byF = far.y - bh * far.scale;
      quad(srN, near.y, srN + 0.42 * near.scale, near.y - 0.12 * near.scale,
        srF + 0.42 * far.scale, byF - 0.12 * far.scale, srF, far.y, concretePat, 1 - fog * 0.5);
      quad(srN, byN, srN + 0.42 * near.scale, byN - 0.12 * near.scale,
        srF + 0.42 * far.scale, byF - 0.12 * far.scale, srF, byF, '#d2d5d3', 1 - fog * 0.5);

      // Металлический отбойник слева
      const glN = slN - 0.3 * near.scale, glF = slF - 0.3 * far.scale;
      ctx.strokeStyle = `rgba(160,170,180,${0.85 - fog * 0.5})`;
      ctx.lineWidth = Math.max(1, near.scale * 0.10);
      ctx.beginPath();
      ctx.moveTo(glN, near.y - 0.6 * near.scale);
      ctx.lineTo(glF, far.y - 0.6 * far.scale);
      ctx.stroke();

      // Сосны
      if (Math.floor(s / 14) !== Math.floor((s - step) / 14)) {
        const idx = Math.floor(s / 14);
        for (const side of [-1]) {
          const lat = side * (ROAD.halfWidth + ROAD.shoulder + 6 + (idx % 5) * 9);
          const ss = s + ((idx * 37) % 9);
          const pt = proj(ss, lat, terrainHeight(ss, lat));
          const th = 8.2 * pt.scale;
          if (th < 4 || th > H * 1.2) continue;
          ctx.globalAlpha = 1 - fog * 0.85;
          ctx.drawImage(pineSprite, pt.x - th * 0.27, pt.y - th, th * 0.54, th);
          ctx.globalAlpha = 1;
        }
      }
    }

    // Машины трафика (дальние → ближние)
    const ahead = cars.filter((c) => c.s > state.s + 3).sort((a, b) => b.s - a.s);
    for (const c of ahead) {
      const pt = proj(c.s, c.lateral);
      if (pt.camZ > 340 || pt.depth < 1.2) continue;
      const w = 2.05 * pt.scale;
      const h = w * (290 / 512);
      const fog = Math.max(0, Math.min(0.55, (pt.camZ - 90) / 420));
      ctx.globalAlpha = 1 - fog * 0.65;
      ctx.drawImage(c.sprite, pt.x - w * 0.5, pt.y - h * 0.86, w, h);
      ctx.globalAlpha = 1;
    }
  }

  function drawPlayerCar(steer) {
    const w = Math.min(W * (W > H ? 0.30 : 0.58), 460);
    const h = w * (290 / 512);
    const cx = W * 0.5 - w * 0.04 + (mode !== 'menu' ? steer * 12 : 0);
    const cy = Math.min(H * 0.90, H - h * 0.52 - 8) + (shake > 0 ? (Math.random() - 0.5) * 8 : 0);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(steer * 0.022);
    ctx.drawImage(playerSprite, -w * 0.5, -h * 0.5, w, h);
    if (state.nitroActive) {
      const fl = h * (0.35 + Math.random() * 0.3);
      const g = ctx.createLinearGradient(0, h * 0.12, 0, h * 0.12 + fl);
      g.addColorStop(0, 'rgba(220,250,255,0.95)');
      g.addColorStop(0.4, 'rgba(56,214,255,0.75)');
      g.addColorStop(1, 'rgba(56,214,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-w * 0.045, h * 0.12);
      ctx.lineTo(w * 0.045, h * 0.12);
      ctx.lineTo(0, h * 0.12 + fl);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function render() {
    sampleRoad(state.s, base);
    drawSky();
    drawRoad();
    drawPlayerCar(mode === 'menu' ? Math.sin(state.time * 0.4) * 0.18 : input.steer);

    let near = null;
    for (const c of cars) {
      const ds = c.s - state.s;
      if (ds < 8 || ds > 140 || Math.abs(c.lateral - state.lateral) > 3.6) continue;
      if (!near || ds < near.ds) near = { ds, c };
    }
    if (near && mode === 'race') {
      const pt = proj(near.c.s, near.c.lateral, 1.9);
      ui.setDistMarker({ x: pt.x, y: pt.y }, near.ds);
    } else ui.setDistMarker(null, 0);
    if (shake > 0) shake = Math.max(0, shake - 0.04);
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    state.time += dt;
    ui.tickRotate(dt);
    if (mode === 'race') {
      physics(dt);
      if (mode === 'race') {
        sound.update(state.speed, ui.save.autoGas || state.nitroActive ? 1 : input.gas, state.nitroActive);
        ui.updateHud(dt, state);
      }
    } else if (mode === 'menu') {
      state.s += 32 * dt;
      state.speed = 32;
      state.speedKmh = 115.2;
      state.lateral += (laneCenter(0) - state.lateral) * Math.min(1, 2 * dt);
      updateTraffic(dt);
    }
    render();
  }
  reset();
  ui.showScreen('menu');
  requestAnimationFrame(frame);
}
