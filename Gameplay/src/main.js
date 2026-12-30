// Точка входа: загрузка текстур → 3D (WebGL) или текстурированный 2D-резерв
import * as THREE from '../vendor/three.module.js?v=16';
import { QUALITY, detectDefaultQuality } from './config.js?v=16';
import { Sound } from './audio.js?v=16';
import { Input } from './input.js?v=16';
import { UI } from './ui.js?v=16';
import { loadTextures } from './textures.js?v=16';

const canvas = document.getElementById('game');
const errorBox = document.getElementById('errorBox');
function fatal(err) {
  if (errorBox) {
    errorBox.textContent = 'Ошибка запуска: ' + (err?.message || err);
    errorBox.classList.remove('hidden');
  }
  console.error(err);
}

try {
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

  // Пробуем получить WebGL-контекст напрямую: разблокирует 3D в Brave на Android
  let gl = null;
  for (const name of ['webgl2', 'webgl', 'experimental-webgl']) {
    try {
      gl = canvas.getContext(name, { antialias: false, failIfMajorPerformanceCaveat: false });
      if (gl) break;
    } catch { /* следующий вариант */ }
  }

  let renderer = null;
  if (gl) {
    try {
      renderer = new THREE.WebGLRenderer({
        canvas, context: gl, antialias: QUALITY[detectDefaultQuality()].antialias,
      });
    } catch { renderer = null; }
  }

  if (renderer) {
    // Загружаем ВСЕ текстуры до первого кадра рендера
    const textures = await loadTextures(Math.min(4, renderer.capabilities.getMaxAnisotropy()));
    const { startGame3D } = await import('./game3d.js?v=16');
    startGame3D({ ui, input, sound, renderer, hooks, textures });
  } else {
    let target = canvas;
    if (!canvas.getContext('2d')) {
      target = document.createElement('canvas');
      target.id = 'game';
      canvas.replaceWith(target);
    }
    const { startFallback } = await import('./fallback2d.js?v=16');
    startFallback({ canvas: target, ui, input, sound });
  }
} catch (err) {
  fatal(err);
}
