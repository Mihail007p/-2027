// Загрузка и подготовка текстур: PNG с диска → THREE.Texture с готовым изображением.
// Все текстуры загружаются ДО старта рендера, чтобы в WebGL никогда не попадал
// пустой сэмплер (частая причина «исчезнувших текстур» на мобильных драйверах).
import * as THREE from '../vendor/three.module.js?v=17';

const VERSION = '?v=17';
const FILES = {
  asphalt: 'asphalt.png',
  grass: 'grass.png',
  rock: 'rock.png',
  concrete: 'concrete.png',
  pine: 'pine.png',
  snow: 'snow.png',
};

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Не загрузилась текстура: ' + url));
    img.src = url;
  });
}

function makeTexture(image, anisotropy) {
  // Копируем в canvas: одинаково надёжно для HTMLImageElement и ImageBitmap,
  // на всех мобильных WebGL-реализациях (включая Mali-G52 / Brave).
  const w = image.naturalWidth || image.width || image.displayWidth;
  const h = image.naturalHeight || image.height || image.displayHeight;
  const [c, ctx] = canvas(w, h);
  ctx.drawImage(image, 0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(anisotropy || 2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Загружает все PNG и возвращает готовые THREE.Texture */
export async function loadTextures(anisotropy = 2) {
  const entries = await Promise.all(
    Object.entries(FILES).map(async ([key, file]) => {
      const img = await loadImage(`./textures/${file}${VERSION}`);
      return [key, makeTexture(img, anisotropy)];
    })
  );
  return Object.fromEntries(entries);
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
