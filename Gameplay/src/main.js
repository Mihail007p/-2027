// Точка входа: общий интерфейс/ввод/звук + выбор 3D (WebGL) или текстурированного 2D
import * as THREE from '../vendor/three.module.js?v=15';
import { QUALITY, detectDefaultQuality } from './config.js?v=15';
import { Sound } from './audio.js?v=15';
import { Input } from './input.js?v=15';
import { UI } from './ui.js?v=15';

const canvas = document.getElementById('game');
const sound = new Sound();
const input = new Input();
const hooks = {};

const ui = new UI({
  onStart: () => {},
  onPause: () => {},
  onResume: () => {},
  onMenu: () => {},
  onQualityChange: (key) => hooks.onQualityChange?.(key),
  onSoundChange: (on) => sound.setMuted(!on),
  onAutoGasChange: () => {},
  onTiltChange: (on) => input.enableTilt(on),
  onSensitivityChange: (v) => { input.sensitivity = v; },
});
sound.setMuted(!ui.save.sound);

// Пробуем получить WebGL-контекст напрямую: это разблокирует 3D в Brave, где
// стандартная high-performance-подсказка мешает созданию контекста
let gl = null;
for (const name of ['webgl2', 'webgl', 'experimental-webgl']) {
  try {
    gl = canvas.getContext(name, { antialias: false, failIfMajorPerformanceCaveat: false });
    if (gl) break;
  } catch { /* пробуем следующий вариант */ }
}

let renderer = null;
if (gl) {
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, context: gl, antialias: QUALITY[detectDefaultQuality()].antialias,
    });
  } catch {
    renderer = null;
  }
}

if (renderer) {
  const { startGame3D } = await import('./game3d.js?v=15');
  startGame3D({ ui, input, sound, renderer, hooks });
} else {
  // Если canvas уже привязан к неудавшемуся WebGL, создаём чистый canvas для 2D
  let target = canvas;
  if (!canvas.getContext('2d')) {
    target = document.createElement('canvas');
    target.id = 'game';
    canvas.replaceWith(target);
  }
  const { startFallback } = await import('./fallback2d.js?v=15');
  startFallback({ canvas: target, ui, input, sound });
}
