// APEX DRIVE — горный серпантин: игровой цикл, физика, камера, HUD
import * as THREE from '../vendor/three.module.js?v=17';
import { ROAD, PHYSICS, QUALITY, detectDefaultQuality } from './config.js?v=17';
import { sampleRoad, laneCenter } from './road.js?v=17';
import { createEnvTexture } from './textures.js?v=17';
import { World } from './world.js?v=17';
import { createCar } from './car.js?v=17';
import { Traffic } from './traffic.js?v=17';
import { Effects } from './effects.js?v=17';

const state = {
  mode: 'menu', s: 0, lateral: 0, lateralVel: 0, speed: 0,
  nitro: 100, health: PHYSICS.maxHealth, invuln: 0,
  score: 0, distance: 0, overtakes: 0, maxSpeedKmh: 0,
  gear: 1, rpm: 0, nitroActive: false, speedAlpha: 0, time: 0,
};

export function startGame3D({ ui, input, sound, renderer, hooks, textures }) {
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 1300);
camera.rotation.order = 'YXZ';

let qualityKey = detectDefaultQuality();
let quality = QUALITY[qualityKey];
let autoQuality = qualityKey === 'auto';
scene.environment = quality.envMap ? createEnvTexture(renderer) : null;

let world = new World(scene, renderer, quality, textures);
let traffic = new Traffic(scene, quality.traffic);
let effects = new Effects(scene, quality.particles);

const player = createCar({ color: 0xf2f4f7, player: true, flames: true });
player.group.rotation.order = 'YXZ';
player.group.traverse((o) => {
  if (o.isMesh && o.geometry?.type !== 'PlaneGeometry') o.castShadow = true;
});
scene.add(player.group);

input.sensitivity = ui.save.sensitivity;
input.onPause = () => {
  if (state.mode === 'race') pauseRace();
  else if (state.mode === 'pause') resumeRace();
};
sound.setMuted(!ui.save.sound);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  ui.checkOrientation();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));
resize();

function setQuality(key) {
  if (!QUALITY[key]) return;
  qualityKey = key;
  quality = QUALITY[key];
  const oldEnv = scene.environment;
  scene.environment = quality.envMap ? createEnvTexture(renderer) : null;
  if (oldEnv) oldEnv.dispose();
  world.dispose();
  traffic.dispose();
  world = new World(scene, renderer, quality, textures);
  traffic = new Traffic(scene, quality.traffic);
  traffic.reset(state.s);
  resize();
}
hooks.onQualityChange = setQuality;

function resetState() {
  state.s = 0;
  state.lateral = laneCenter(0);
  state.lateralVel = 0;
  state.speed = 22;
  state.speedKmh = 22 * 3.6;
  state.nitro = 100;
  state.health = PHYSICS.maxHealth;
  state.invuln = 0;
  state.score = 0;
  state.distance = 0;
  state.overtakes = 0;
  state.maxSpeedKmh = 0;
  state.nitroActive = false;
  world.update(state.s, player.group.position);
  traffic.reset(state.s);
}

function startRace() {
  try {
    sound.init();
    sound.resume();
    resetState();
    state.mode = 'race';
    ui.showScreen('race');
    sound.beep(620, 0.12);
  } catch (err) {
    ui.showError(err?.message || String(err));
    console.error(err);
  }
}

function pauseRace() {
  if (state.mode !== 'race') return;
  state.mode = 'pause';
  sound.pause();
  ui.showScreen('pause');
}
function resumeRace() {
  if (state.mode !== 'pause') return;
  state.mode = 'race';
  sound.resume();
  ui.showScreen('race');
}
function toMenu() {
  state.mode = 'menu';
  resetState();
  sound.resume();
  ui.showScreen('menu');
}
function endRace(reason) {
  state.mode = 'results';
  sound.pause();
  ui.setDistMarker(null, 0);
  ui.showResults({ ...state, reason });
}

const roadSample = {};
const carPos = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camLook = new THREE.Vector3();
const camSmooth = new THREE.Vector3();
const lookSmooth = new THREE.Vector3();
const projVec = new THREE.Vector3();
let camInit = false;

function placePlayer(dt, demo = false) {
  sampleRoad(state.s, roadSample);
  const p = roadSample;
  carPos.set(p.x + p.rx * state.lateral, p.y, p.z + p.rz * state.lateral);
  player.group.position.copy(carPos);

  const steer = demo ? Math.sin(state.time * 0.4) * 0.18 : input.steer;
  const yaw = demo ? 0 : -Math.atan2(state.lateralVel, Math.max(14, state.speed)) * 0.40;
  player.group.rotation.set(
    -Math.atan(p.slope) * 0.92,
    p.heading + yaw,
    -(steer * 0.04 + (demo ? 0 : state.lateralVel * 0.004))
  );
  player.spinWheels(state.speed * dt);
  player.setSteer(-steer * 0.34);
  player.setBraking(!demo && input.brake > 0);
  if (player.flameGroup) {
    player.flameGroup.visible = state.nitroActive;
    if (state.nitroActive) player.flameGroup.scale.set(1, 1, 0.85 + Math.random() * 0.5);
  }
}

function updateCamera(dt) {
  const p = roadSample;
  // Низкая камера чуть слева за задней частью — как на референсе
  const behind = 6.6 + (state.speed / PHYSICS.maxSpeed) * 1.0;
  const height = 2.28 + (state.nitroActive ? -0.10 : 0);
  const side = -0.35;
  camDesired.set(
    carPos.x - p.fx * behind + p.rx * side,
    carPos.y + height,
    carPos.z - p.fz * behind + p.rz * side
  );
  camLook.set(
    carPos.x + p.fx * 20 + p.rx * (side * 0.4),
    carPos.y + 1.05,
    carPos.z + p.fz * 20 + p.rz * (side * 0.4)
  );
  if (!camInit) {
    camSmooth.copy(camDesired);
    lookSmooth.copy(camLook);
    camInit = true;
  } else {
    camSmooth.lerp(camDesired, 1 - Math.exp(-8.5 * dt));
    lookSmooth.lerp(camLook, 1 - Math.exp(-10 * dt));
  }
  const sh = effects.shake;
  camera.position.set(
    camSmooth.x + (Math.random() - 0.5) * sh * 0.3,
    camSmooth.y + (Math.random() - 0.5) * sh * 0.25,
    camSmooth.z + (Math.random() - 0.5) * sh * 0.2
  );
  camera.lookAt(lookSmooth);
  camera.rotation.z += -p.curvature * state.speed * 0.045;
  const targetFov = 60 + (state.speed / PHYSICS.maxSpeed) * 9 + (state.nitroActive ? 7 : 0);
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-5 * dt));
  camera.updateProjectionMatrix();
}

function physicsStep(dt) {
  const steer = input.steer;
  const gas = ui.save.autoGas ? 1 : input.gas;
  const brake = input.brake;
  state.nitroActive = input.nitro && state.nitro > 0.5 && state.speed > 8;

  let acc = 0;
  if (gas && !brake) acc = PHYSICS.accel * (1 - 0.52 * (state.speed / PHYSICS.maxSpeed));
  if (state.nitroActive) acc += PHYSICS.nitroPower;
  if (brake) acc -= PHYSICS.brake;
  acc -= PHYSICS.drag * state.speed * state.speed + (brake ? 0 : PHYSICS.coastDrag * 0.35);

  const maxV = state.nitroActive ? PHYSICS.nitroMaxSpeed : PHYSICS.maxSpeed;
  state.speed = Math.max(0, Math.min(maxV, state.speed + acc * dt));

  if (state.nitroActive) state.nitro = Math.max(0, state.nitro - PHYSICS.nitroDrain * dt);
  else state.nitro = Math.min(100, state.nitro + PHYSICS.nitroRegen * dt);

  const p = sampleRoad(state.s, roadSample);
  const offRoad = Math.abs(state.lateral) > ROAD.halfWidth - 0.25;
  if (offRoad) {
    state.speed = Math.max(0, Math.min(PHYSICS.offRoadMaxSpeed, state.speed - PHYSICS.offRoadDrag * dt));
    if (Math.random() < dt * 10) effects.smoke(carPos, 1);
  }

  const centrifugal = p.curvature * state.speed * state.speed * PHYSICS.centrifugal;
  const targetLatVel = steer * PHYSICS.steerRate * (0.35 + 0.65 * Math.min(1, state.speed / 24)) + centrifugal;
  state.lateralVel += (targetLatVel - state.lateralVel) * Math.min(1, PHYSICS.steerSmooth * dt);
  state.lateral += state.lateralVel * dt;
  const limit = ROAD.halfWidth + ROAD.shoulder - 0.30;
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

  const events = traffic.checkInteractions(state.s, state.lateral, state.speed);
  for (const ev of events) {
    if (ev.type === 'crash' && state.invuln <= 0) {
      state.health -= 1;
      state.speed *= PHYSICS.crashPenalty;
      state.lateral += Math.sign(state.lateral - ev.car.lateral || 1) * 0.9;
      state.invuln = 1.5;
      effects.burstSparks(carPos.clone().add(new THREE.Vector3(0, 0.65, 0)), 16);
      sound.crash();
      ui.flash();
      ui.toast('СТОЛКНОВЕНИЕ', true);
      navigator.vibrate?.(120);
      if (state.health <= 0) { endRace('crash'); return; }
    } else if (ev.type === 'nearMiss') {
      state.nitro = Math.min(100, state.nitro + PHYSICS.nitroNearMiss);
      state.score += 400;
      ui.toast('ВПРИТЫК  +400');
      sound.beep(980, 0.1);
      navigator.vibrate?.(25);
    } else if (ev.type === 'overtake') {
      state.overtakes += 1;
      if (!ev.nearMissed) {
        state.score += 200;
        state.nitro = Math.min(100, state.nitro + PHYSICS.nitroOvertake);
        ui.toast('ОБГОН  +200');
        sound.beep(740, 0.08);
      }
    }
  }
}

let fpsFrames = 0, fpsTime = 0, lowFpsTime = 0;
function monitorPerformance(dt) {
  if (!autoQuality) return;
  fpsFrames++; fpsTime += dt;
  if (fpsTime >= 2.0) {
    const fps = fpsFrames / fpsTime;
    fpsFrames = 0; fpsTime = 0;
    if (fps < 36) {
      lowFpsTime += 2;
      if (lowFpsTime >= 4) {
        lowFpsTime = 0;
        if (qualityKey === 'high') setQuality('medium');
        else if (qualityKey === 'medium') setQuality('low');
        ui.toast('Качество оптимизировано', true);
      }
    } else lowFpsTime = 0;
  }
}

function updateDistMarker() {
  const near = traffic.nearestAhead(state.s, state.lateral);
  if (!near) { ui.setDistMarker(null, 0); return; }
  projVec.set(near.car.mesh.group.position.x, near.car.mesh.group.position.y + 1.9, near.car.mesh.group.position.z);
  projVec.project(camera);
  if (projVec.z > 1) { ui.setDistMarker(null, 0); return; }
  const x = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
  ui.setDistMarker({ x, y }, near.ds);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  state.time += dt;
  ui.tickRotate(dt);

  if (state.mode === 'race') {
    physicsStep(dt);
    if (state.mode === 'race') {
      traffic.update(dt, state.s);
      effects.update(dt);
      placePlayer(dt);
      updateCamera(dt);
      world.update(state.s, carPos);
      sound.update(state.speed, ui.save.autoGas || state.nitroActive ? 1 : input.gas, state.nitroActive);
      ui.updateHud(dt, state);
      updateDistMarker();
      monitorPerformance(dt);
    }
  } else if (state.mode === 'menu') {
    state.s += 32 * dt;
    state.speed = 32;
    state.speedKmh = 32 * 3.6;
    state.lateral += (laneCenter(0) - state.lateral) * Math.min(1, 2 * dt);
    traffic.update(dt, state.s);
    effects.update(dt);
    placePlayer(dt, true);
    updateCamera(dt);
    world.update(state.s, carPos);
    sound.update(0, 0, false);
  } else {
    effects.update(dt);
  }
  renderer.render(scene, camera);
}

ui.cb.onStart = startRace;
ui.cb.onPause = pauseRace;
ui.cb.onResume = resumeRace;
ui.cb.onMenu = toMenu;
ui.showScreen('menu');
requestAnimationFrame(frame);
}
