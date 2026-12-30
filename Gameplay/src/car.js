// Детализированная модель среднемоторного гиперкара (референс: белый гиперкар)
// Оси: +Z вперёд, +X вправо, +Y вверх; колёса касаются y = 0
import * as THREE from '../vendor/three.module.js?v=17';
import { createShadowTexture, createGlowTexture } from './textures.js?v=17';

let shared = null;
function S() {
  if (shared) return shared;
  shared = {
    shadowTex: createShadowTexture(),
    glowTex: createGlowTexture('rgba(255,250,235,1)', 'rgba(255,250,235,0)'),
    tire: new THREE.MeshLambertMaterial({ color: 0x121417 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x252930, metalness: 0.85, roughness: 0.28 }),
    rimSilver: new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 0.95, roughness: 0.20 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x171a1f, metalness: 0.35, roughness: 0.42 }),
    black: new THREE.MeshLambertMaterial({ color: 0x111317 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdde3ea, metalness: 1.0, roughness: 0.12 }),
    caliper: new THREE.MeshLambertMaterial({ color: 0xe0342e }),
    headlight: new THREE.MeshBasicMaterial({ color: 0xf2f9ff }),
    shadow: new THREE.MeshBasicMaterial({
      map: createShadowTexture(), transparent: true, depthWrite: false, opacity: 0.72,
    }),
    flameOuter: new THREE.MeshBasicMaterial({
      color: 0x38cfff, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
    flameCore: new THREE.MeshBasicMaterial({
      color: 0xfff2c8, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  };
  return shared;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

function extrudedProfile(points, width, bevel, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();
  const depth = width - bevel * 2;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: bevel > 0.04 ? 3 : 1, curveSegments: 3,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function createWheel(s, lowDetail) {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  const seg = lowDetail ? 12 : 22;

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.29, seg), s.tire);
  tire.rotation.z = Math.PI / 2;
  spin.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.30, seg), s.rimDark);
  rim.rotation.z = Math.PI / 2;
  spin.add(rim);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.302, 12), s.chrome);
  disc.rotation.z = Math.PI / 2;
  spin.add(disc);

  // Тонкие спицы (тёмные с серебряной гранью)
  const spokes = lowDetail ? 5 : 10;
  const spokeGeo = new THREE.BoxGeometry(0.308, 0.024, 0.052);
  for (let i = 0; i < spokes; i++) {
    const sp = new THREE.Mesh(spokeGeo, i % 2 ? s.rimSilver : s.rimDark);
    sp.rotation.x = (i / spokes) * Math.PI * 2;
    spin.add(sp);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.315, 10), s.rimSilver);
  hub.rotation.z = Math.PI / 2;
  spin.add(hub);

  pivot.add(spin);
  return { pivot, spin };
}

export function createCar({ color = 0xf2f4f7, lowDetail = false, player = false, flames = false } = {}) {
  const s = S();
  const group = new THREE.Group();

  const bodyMat = player
    ? new THREE.MeshPhysicalMaterial({
        color, metalness: 0.24, roughness: 0.16, clearcoat: 1.0, clearcoatRoughness: 0.06,
      })
    : new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.28 });

  const glassMat = player
    ? new THREE.MeshPhysicalMaterial({
        color: 0x0b141f, metalness: 0.12, roughness: 0.05,
        clearcoat: 1.0, transparent: true, opacity: 0.86,
      })
    : new THREE.MeshStandardMaterial({ color: 0x111c28, metalness: 0.3, roughness: 0.12 });

  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x8e0c10, emissive: 0xff1e22, emissiveIntensity: 0.6, roughness: 0.25,
  });

  // Низкий клиновидный кузов
  const body = extrudedProfile([
    [-2.20, 0.24], [-2.26, 0.62], [-2.12, 0.86], [-1.55, 0.99],
    [-0.95, 1.03], [0.12, 1.02], [1.22, 0.87], [1.96, 0.68],
    [2.24, 0.44], [2.18, 0.22], [-2.04, 0.20],
  ], 1.98, player ? 0.075 : 0.04, bodyMat);
  group.add(body);

  // Кабина-пузырь
  const cabin = extrudedProfile([
    [-1.28, 0.98], [-0.92, 1.29], [-0.18, 1.37], [0.56, 1.22], [1.08, 0.93],
  ], lowDetail ? 1.36 : 1.44, lowDetail ? 0.02 : 0.04, glassMat);
  group.add(cabin);

  // Мускулистые задние крылья над колёсами
  if (!lowDetail) {
    for (const side of [-1, 1]) {
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), bodyMat);
      haunch.scale.set(0.34, 0.30, 0.92);
      haunch.position.set(side * 0.83, 0.72, -1.38);
      group.add(haunch);

      // Боковой воздухозаборник и чёрная лопасть
      group.add(box(0.10, 0.30, 0.62, s.carbon, side * 0.96, 0.60, -0.68));
      group.add(box(0.06, 0.06, 0.70, bodyMat, side * 0.98, 0.78, -0.65));
      group.add(box(0.07, 0.08, 2.55, s.carbon, side * 0.97, 0.24, 0.0)); // юбка

      // Зеркало на тонкой стойке
      group.add(box(0.18, 0.075, 0.12, s.carbon, side * 1.04, 1.02, 0.78));
      group.add(box(0.07, 0.03, 0.05, s.black, side * 0.95, 0.98, 0.78));

      // Стойка крыши
      const pillar = box(0.055, 0.42, 0.07, s.carbon, side * 0.66, 1.15, 0.55);
      pillar.rotation.x = -0.65;
      group.add(pillar);
    }
    // Чёрная полоса на крыше
    group.add(box(0.36, 0.025, 1.05, s.carbon, 0, 1.405, -0.22));

    // Решётка моторного отсека с ламелями (сигнатура референса)
    const deck = box(0.92, 0.035, 1.22, s.carbon, 0, 1.045, -1.38);
    deck.rotation.x = -0.06;
    group.add(deck);
    for (let i = 0; i < 7; i++) {
      const louver = box(0.80, 0.022, 0.055, s.rimDark, 0, 1.072, -1.88 + i * 0.16);
      louver.rotation.x = -0.22;
      group.add(louver);
    }
    // Два гребня по бокам моторного отсека
    for (const side of [-1, 1]) {
      const fin = box(0.07, 0.10, 1.10, bodyMat, side * 0.56, 1.075, -1.36);
      fin.rotation.x = -0.06;
      group.add(fin);
    }
  } else {
    // Упрощённая чёрная крышка мотора для трафика
    group.add(box(0.80, 0.02, 0.90, s.carbon, 0, 1.05, -1.35));
  }

  // Передний сплиттер и фары
  group.add(box(1.94, 0.055, 0.30, s.carbon, 0, 0.21, 2.10));
  for (const side of [-1, 1]) {
    group.add(box(0.42, 0.055, 0.05, s.headlight, side * 0.66, 0.70, 2.21));
    if (!lowDetail) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: s.glowTex, transparent: true, opacity: 0.35,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.position.set(side * 0.66, 0.70, 2.28);
      glow.scale.set(0.65, 0.40, 1);
      group.add(glow);
    }
  }

  // Задняя полоса стоп-сигналов во всю ширину
  group.add(box(1.74, 0.045, 0.045, brakeMat, 0, 0.82, -2.275));
  for (const side of [-1, 1]) {
    group.add(box(0.42, 0.075, 0.05, brakeMat, side * 0.62, 0.78, -2.27));
  }
  // Чёрная задняя панель и диффузор
  group.add(box(1.68, 0.30, 0.05, s.carbon, 0, 0.52, -2.275));
  group.add(box(1.84, 0.20, 0.28, s.carbon, 0, 0.26, -2.18));
  for (let i = -2; i <= 2; i++) {
    group.add(box(0.025, 0.14, 0.24, s.black, i * 0.28, 0.26, -2.26));
  }
  // Центральный выхлоп
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12), s.chrome);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0, 0.34, -2.28);
  group.add(exhaust);

  // Невысокий активный спойлер
  if (!lowDetail) {
    for (const side of [-1, 1]) group.add(box(0.05, 0.13, 0.12, s.carbon, side * 0.70, 0.94, -2.06));
    group.add(box(1.74, 0.04, 0.22, s.carbon, 0, 1.02, -2.08));
  }

  // Пламя нитро
  let flameGroup = null;
  if (flames) {
    flameGroup = new THREE.Group();
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.4, 8), s.flameOuter);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(0, 0.34, -2.98);
    flameGroup.add(outer);
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.85, 8), s.flameCore);
    core.rotation.x = -Math.PI / 2;
    core.position.set(0, 0.34, -2.70);
    flameGroup.add(core);
    flameGroup.visible = false;
    group.add(flameGroup);
  }

  // Колёса
  const wheels = [];
  const frontPivots = [];
  for (const sz of [1.45, -1.42]) {
    for (const sx of [-0.94, 0.94]) {
      const w = createWheel(s, lowDetail);
      w.pivot.position.set(sx, 0.37, sz);
      group.add(w.pivot);
      wheels.push(w.spin);
      if (sz > 0) frontPivots.push(w.pivot);
      if (!lowDetail) {
        const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.10), s.caliper);
        caliper.position.set(sx * 0.84, 0.37, sz - 0.05);
        group.add(caliper);
      }
    }
  }

  // Контактная тень (дополняет реальную тень от солнца)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.3), s.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  group.add(shadow);

  return {
    group,
    bodyMat,
    flameGroup,
    spinWheels(distance) {
      const a = distance / 0.37;
      for (const w of wheels) w.rotation.x -= a;
    },
    setSteer(angle) {
      for (const p of frontPivots) p.rotation.y = angle;
    },
    setBraking(on) {
      brakeMat.emissiveIntensity = on ? 2.4 : 0.6;
    },
  };
}
