// Запуск: сборка текстур → UI/звук → игровой цикл Canvas 2D
import { buildAssets } from './textures.js?v=19';
import { startGame } from './game.js?v=19';

const SAVE_KEY = 'apex_drive_canvas_save';
const $ = (id) => document.getElementById(id);

const save = Object.assign({ sound: true, autoGas: true, tilt: false, best: 0 }, (() => {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { return {}; }
})());
const store = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {} };

// Простой звук на WebAudio (двигатель, нитро, удар)
class Sound {
  constructor() { this.ctx = null; this.osc = null; this.gain = null; }
  init() {
    if (this.ctx || !save.sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.osc = this.ctx.createOscillator();
      this.osc.type = 'sawtooth';
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0001;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420;
      this.osc.connect(lp); lp.connect(this.gain); this.gain.connect(this.ctx.destination);
      this.osc.start();
    } catch {}
  }
  resume() { if (this.ctx?.state === 'suspended') this.ctx.resume(); }
  pause() { if (this.gain) this.gain.gain.value = 0.0001; }
  update(speed, gas, nitro) {
    if (!this.ctx || !this.gain) return;
    const f = 48 + speed * 2.2 + (nitro ? 50 : 0);
    this.osc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.06);
    this.gain.gain.setTargetAtTime(save.sound ? (0.018 + (nitro ? 0.015 : 0)) * (gas ? 1 : 0.3) : 0.0001, this.ctx.currentTime, 0.08);
  }
  crash() {
    if (!this.ctx || !save.sound) return;
    try {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(140, this.ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.25);
      g.gain.setValueAtTime(0.12, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.28);
      o.connect(g); g.connect(this.ctx.destination); o.start(); o.stop(this.ctx.currentTime + 0.3);
    } catch {}
  }
}
const sound = new Sound();

// UI
const screens = { menu: $('menu'), pause: $('pause'), over: $('results'), settings: $('settings') };
let currentScreen = 'menu';
function showScreen(name) {
  if (name === 'race') {
    Object.values(screens).forEach((el) => el?.classList.add('hidden'));
    $('hud').classList.remove('hidden');
    currentScreen = 'race';
    return;
  }
  $('hud').classList.toggle('hidden', name !== 'pause');
  for (const [k, el] of Object.entries(screens)) el?.classList.toggle('hidden', k !== name);
  currentScreen = name;
}

const CIRC = 528; // 2πr при r=84
const ui = {
  save,
  cb: {},
  showScreen,
  checkOrientation() {
    const hint = $('rotateHint');
    if (!hint) return;
    const portrait = window.innerHeight > window.innerWidth;
    hint.classList.toggle('hidden', !portrait || sessionStorage.getItem('rotateClosed') === '1');
  },
  updateHud(dt, st) {
    $('distVal').textContent = st.distance.toFixed(2) + ' КМ';
    $('scoreVal').textContent = Math.floor(st.score).toString();
    $('speedVal').textContent = st.speedKmh.toString();
    $('gaugeArc').style.strokeDasharray = `${Math.min(1, st.speedKmh / 320) * CIRC * 0.75} ${CIRC}`;
    $('nitroFill').style.transform = `scaleX(${Math.max(0.01, st.nitro / 100)})`;
    $('hearts').textContent = '❤ '.repeat(Math.max(0, st.health)).trim() || '—';
  },
  tickRotate() {},
  toast() {},
  flash() {},
  showResults(st) {
    $('resultStats').innerHTML =
      `Дистанция: <b>${st.distance.toFixed(2)} КМ</b><br>` +
      `Счёт: <b>${Math.floor(st.score)}</b><br>` +
      `Обгоны: <b>${st.overtakes}</b><br>` +
      `Макс. скорость: <b>${st.maxSpeedKmh} КМ/Ч</b>`;
    if (Math.floor(st.score) > save.best) { save.best = Math.floor(st.score); $('bestVal').textContent = save.best; store(); }
    showScreen('over');
  },
};

$('bestVal').textContent = save.best;
$('optSound').checked = save.sound;
$('optAutoGas').checked = save.autoGas;
$('optTilt').checked = save.tilt;
$('optSound').addEventListener('change', (e) => { save.sound = e.target.checked; store(); });
$('optAutoGas').addEventListener('change', (e) => { save.autoGas = e.target.checked; store(); });
$('optTilt').addEventListener('change', (e) => { save.tilt = e.target.checked; store(); });
$('settingsBtn').addEventListener('click', () => showScreen('settings'));
$('settingsBack').addEventListener('click', () => showScreen('menu'));
$('rotateBtn').addEventListener('click', () => { sessionStorage.removeItem('rotateClosed'); ui.checkOrientation(); });
$('closeRotate').addEventListener('click', () => { sessionStorage.setItem('rotateClosed', '1'); $('rotateHint').classList.add('hidden'); });
$('resumeBtn').addEventListener('click', () => ui.cb.onResume?.());
$('pauseMenuBtn').addEventListener('click', () => ui.cb.onMenu?.());
$('againBtn').addEventListener('click', () => ui.cb.onRestart?.());
$('resultsMenuBtn').addEventListener('click', () => ui.cb.onMenu?.());
document.querySelector('[data-action="pause"]')?.addEventListener('click', () => ui.togglePause?.());
document.querySelectorAll('[data-action]').forEach((el) => {
  el.addEventListener('pointerdown', () => el.classList.add('pressed'));
  const up = () => el.classList.remove('pressed');
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', up);
});

// Текстуры строятся до первого кадра
const assets = buildAssets();
const game = startGame({ canvas: $('game'), assets, ui, sound });
$('startBtn').addEventListener('click', () => game.startRace());
ui.checkOrientation();
