// Процедурные текстуры для дневной горной трассы
import * as THREE from '../vendor/three.module.js?v=15';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

export function createAsphaltTexture(anisotropy = 4) {
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = '#383c42';
  ctx.fillRect(0, 0, 512, 512);

  const img = ctx.getImageData(0, 0, 512, 512);
  const d = img.data;
  let seed = 90210;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 30;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  // Тёмные колейные полосы по центрам двух полос
  for (const cx of [128, 384]) {
    const g = ctx.createLinearGradient(cx - 38, 0, cx + 38, 0);
    g.addColorStop(0, 'rgba(8,10,12,0)');
    g.addColorStop(0.3, 'rgba(8,10,12,0.16)');
    g.addColorStop(0.7, 'rgba(8,10,12,0.16)');
    g.addColorStop(1, 'rgba(8,10,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 38, 0, 76, 512);
  }

  // Сплошные белые краевые линии
  ctx.fillStyle = 'rgba(244,246,248,0.95)';
  ctx.fillRect(10, 0, 9, 512);
  ctx.fillRect(493, 0, 9, 512);

  // Пунктирная разделительная линия (2 штриха на 20 м)
  for (let y = 0; y < 512; y += 256) {
    ctx.fillRect(252, y + 26, 8, 112);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShadowTexture() {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.55)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.24)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.3, inner.replace(/[\d.]+\)$/, '0.45)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Дневная карта окружения для глянцевой белой краски и стёкол */
export function createEnvTexture(renderer) {
  const [c, ctx] = canvas(512, 256);
  const sky = ctx.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, '#1d63b8');
  sky.addColorStop(0.38, '#6db4eb');
  sky.addColorStop(0.5, '#e6f3fb');
  sky.addColorStop(0.52, '#6b6e64');
  sky.addColorStop(1, '#373a32');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 256);

  const sun = ctx.createRadialGradient(150, 70, 2, 150, 70, 52);
  sun.addColorStop(0, 'rgba(255,255,245,1)');
  sun.addColorStop(0.35, 'rgba(255,250,225,0.65)');
  sun.addColorStop(1, 'rgba(255,250,225,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(90, 10, 120, 120);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(330, 92, 55, 14, 0, 0, 6.283); ctx.fill();
  ctx.beginPath(); ctx.ellipse(410, 112, 40, 10, 0, 0, 6.283); ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  return env;
}
