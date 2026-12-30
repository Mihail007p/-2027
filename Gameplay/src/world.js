// Мир APEX DRIVE: единая скользящая текстурированная лента дороги и рельефа.
// Каждый кадр лента пересчитывается от s-140 м до s+460 м — без пула чанков,
// без индексов переработки и без возможности «дыр» под машиной.
import * as THREE from '../vendor/three.module.js?v=18';
import { ROAD, COLORS } from './config.js?v=18';
import { sampleRoad, terrainHeight } from './road.js?v=18';

const STEP = 10;          // шаг поперечных сечений, м
const BEHIND = 140;       // запас позади камеры, м
const ROWS = 62;          // 61 × 10 м = 610 м видимой ленты
const HW = ROAD.halfWidth;
const SH = ROAD.shoulder;
const EDGE = HW + SH;

const LEFT_X = [-78, -42, -22, -12, -EDGE];
const RIGHT_X = [EDGE, 9, 20, 44, 78];

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** Создаёт ленту с position / normal / uv / index; обновляется на месте каждый кадр */
function makeRibbon(cols) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * cols * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(ROWS * cols * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ROWS * cols * 2), 2));
  const idx = [];
  for (let r = 0; r < ROWS - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = (r + 1) * cols + c, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  geo.setIndex(idx);
  geo.userData.cols = cols;
  return geo;
}

function setV(geo, row, col, x, y, z, u, v, nx = 0, ny = 1, nz = 0) {
  const i = row * geo.userData.cols + col;
  const p = geo.attributes.position.array;
  const n = geo.attributes.normal.array;
  const t = geo.attributes.uv.array;
  p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
  n[i * 3] = nx; n[i * 3 + 1] = ny; n[i * 3 + 2] = nz;
  t[i * 2] = u; t[i * 2 + 1] = v;
}

function finish(geo) {
  geo.attributes.position.needsUpdate = true;
  geo.attributes.normal.needsUpdate = true;
  geo.attributes.uv.needsUpdate = true;
  geo.computeBoundingSphere();
}

function makePineFoliage() {
  const parts = [
    new THREE.ConeGeometry(2.2, 4.2, 8).translate(0, 3.4, 0),
    new THREE.ConeGeometry(1.75, 3.8, 8).translate(0, 5.3, 0),
    new THREE.ConeGeometry(1.2, 3.2, 8).translate(0, 7.1, 0),
  ];
  let vCount = 0, iCount = 0;
  for (const g of parts) { vCount += g.attributes.position.count; iCount += g.index.count; }
  const pos = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const idx = new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array, vo * 3);
    uv.set(g.attributes.uv.array, vo * 2);
    for (let k = 0; k < g.index.count; k++) idx[io + k] = g.index.array[k] + vo;
    vo += g.attributes.position.count;
    io += g.index.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  return geo;
}

export class World {
  constructor(scene, renderer, quality, textures) {
    this.parent = scene;
    this.root = new THREE.Group();
    this.parent.add(this.root);
    this.quality = quality;
    this.textures = textures;
    this.p = sampleRoad(0);
    this.dummy = new THREE.Object3D();

    this.buildSky();
    this.buildLights(renderer);
    this.buildMountainRings();
    this.buildMaterials();
    this.buildRibbons();
    this.update(0);
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Vector3(0x2a / 255, 0x76 / 255, 0xc8 / 255) },
        horizon: { value: new THREE.Vector3(0xbc / 255, 0xdc / 255, 0xf5 / 255) },
        sunDir: { value: new THREE.Vector3(-0.42, 0.52, 0.74).normalize() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir;
        varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
                     mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
        }
        float fbm(vec2 p){
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
          return v;
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y * 1.25 + 0.08, 0.0, 1.0);
          vec3 c = mix(horizon, top, pow(h, 0.62));
          if (d.y > 0.015) {
            vec2 uv = d.xz / (d.y + 0.24) * 1.7;
            float cl = fbm(uv + vec2(2.3, 1.1));
            float cloud = smoothstep(0.56, 0.78, cl) * smoothstep(0.02, 0.22, d.y);
            c = mix(c, vec3(0.98, 0.99, 1.0), cloud * 0.72);
          }
          float sun = pow(max(dot(d, sunDir), 0.0), 220.0);
          c += vec3(1.0, 0.96, 0.84) * sun * 0.65;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(980, 24, 16), mat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    this.root.add(this.sky);
  }

  buildLights(renderer) {
    this.root.add(new THREE.HemisphereLight(0xd9ecff, 0x5d5b4a, 1.25));
    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 2.15);
    this.sunOffset = new THREE.Vector3(-110, 165, 120);
    this.sunLight.position.copy(this.sunOffset);
    if (this.quality.shadows) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(this.quality.shadowSize, this.quality.shadowSize);
      const cam = this.sunLight.shadow.camera;
      cam.left = -34; cam.right = 34; cam.top = 34; cam.bottom = -34;
      cam.near = 20; cam.far = 360;
      this.sunLight.shadow.bias = -0.0008;
      this.sunLight.shadow.normalBias = 0.03;
    }
    this.root.add(this.sunLight);
    this.root.add(this.sunLight.target);
    this.parent.fog = new THREE.Fog(COLORS.fog, 110, this.quality.fogFar);
    renderer.shadowMap.enabled = this.quality.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  buildMountainRings() {
    this.rings = new THREE.Group();
    const addRing = (radius, baseH, amp, seed, snowLine, haze, tex) => {
      const segs = 96, rows = 6;
      const pos = [], col = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const n1 = Math.sin(a * 7 + seed) * 0.5 + Math.sin(a * 13 + seed * 2) * 0.3;
        const n2 = Math.sin(a * 23 + seed * 3) * 0.2;
        const peak = baseH + amp * (0.6 + 0.4 * (n1 + n2)) + hash(i * 3 + seed) * amp * 0.35;
        for (let j = 0; j <= rows; j++) {
          const t = j / rows;
          const y = -45 + t * (peak + 45);
          const r = radius + (1 - t) * 55 + Math.sin(a * 11 + j) * 6;
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
          uv.push(a * 24, y / 40);
          const snow = Math.max(0, Math.min(1, (y - snowLine) / 28));
          const shade = 0.72 + hash(i + j * 7 + seed) * 0.22;
          const v = shade * (1 - snow) + snow;
          col.push(v * (1 - haze) + 0.72 * haze,
                   v * (1 - haze) + 0.82 * haze,
                   v * (1 - haze) + 0.94 * haze);
        }
      }
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < rows; j++) {
          const a = i * (rows + 1) + j, b = (i + 1) * (rows + 1) + j;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
        map: tex, vertexColors: true, flatShading: true, fog: false, side: THREE.DoubleSide,
      }));
      mesh.frustumCulled = false;
      this.rings.add(mesh);
    };
    addRing(820, 120, 175, 3.1, 115, 0.38, this.textures.snow);
    addRing(560, 45, 85, 11.7, 220, 0.18, this.textures.rock);
    this.root.add(this.rings);
  }

  buildMaterials() {
    const t = this.textures;
    this.mats = {
      road: new THREE.MeshLambertMaterial({ map: t.asphalt }),
      grass: new THREE.MeshLambertMaterial({ map: t.grass }),
      rock: new THREE.MeshLambertMaterial({ map: t.rock }),
      concrete: new THREE.MeshLambertMaterial({ map: t.concrete }),
      guard: new THREE.MeshLambertMaterial({ color: 0xa8b0b8 }),
      pine: new THREE.MeshLambertMaterial({ map: t.pine, color: 0xdff0d8 }),
      trunk: new THREE.MeshLambertMaterial({ color: 0x6b4c32 }),
    };
    // Страховочная земля под всей лентой
    const gGeo = new THREE.PlaneGeometry(1800, 1800);
    gGeo.rotateX(-Math.PI / 2);
    const uv = gGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 120, uv.getY(i) * 120);
    this.ground = new THREE.Mesh(gGeo, this.mats.grass);
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -100;
    this.root.add(this.ground);
  }

  buildRibbons() {
    this.geos = {
      road: makeRibbon(2),
      grass: makeRibbon(LEFT_X.length),
      cliff: makeRibbon(RIGHT_X.length),
      shoulderL: makeRibbon(2),
      shoulderR: makeRibbon(2),
      wall: makeRibbon(4),
      guard: makeRibbon(2),
    };
    for (const [key, geo] of Object.entries(this.geos)) {
      const matKey = (key === 'shoulderL' || key === 'shoulderR') ? 'rock' : key;
      const mesh = new THREE.Mesh(geo, this.mats[matKey]);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.root.add(mesh);
    }

    const postGeo = new THREE.BoxGeometry(0.12, 0.78, 0.12);
    this.posts = new THREE.InstancedMesh(postGeo, this.mats.concrete, 60);
    this.posts.frustumCulled = false;
    this.root.add(this.posts);

    const treeCount = this.quality.treesPerChunk * 6;
    this.pineGeo = makePineFoliage();
    this.trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.6, 6).translate(0, 1.3, 0);
    this.pines = new THREE.InstancedMesh(this.pineGeo, this.mats.pine, treeCount);
    this.trunks = new THREE.InstancedMesh(this.trunkGeo, this.mats.trunk, treeCount);
    this.pines.frustumCulled = false;
    this.trunks.frustumCulled = false;
    this.root.add(this.pines, this.trunks);
  }

  /** Пересчёт всей видимой ленты от текущей позиции */
  update(playerS, carPos = null) {
    const s0 = Math.floor((playerS - BEHIND) / STEP) * STEP;
    const { road, grass, cliff, shoulderL, shoulderR, wall, guard } = this.geos;
    const dummy = this.dummy;
    let treeIdx = 0, postIdx = 0;
    const maxTrees = this.pines.count;
    const maxPosts = this.posts.count;

    for (let r = 0; r < ROWS; r++) {
      const s = s0 + r * STEP;
      const p = sampleRoad(s, this.p);
      const { x, y, z, rx, rz, fx, fz, slope } = p;
      const inv = 1 / Math.hypot(1, slope);
      const nx = -fx * slope * inv, ny = inv, nz = -fz * slope * inv;
      const vRoad = s / 20;

      // Асфальт: 0..1 поперёк (краевые и центральная разметка на текстуре)
      setV(road, r, 0, x - rx * HW, y, z - rz * HW, 0, vRoad, nx, ny, nz);
      setV(road, r, 1, x + rx * HW, y, z + rz * HW, 1, vRoad, nx, ny, nz);

      // Левый травянистый склон
      for (let c = 0; c < LEFT_X.length; c++) {
        const lat = LEFT_X[c];
        setV(grass, r, c, x + rx * lat, y + terrainHeight(s, lat), z + rz * lat,
          (lat + EDGE) / 10, s / 10, nx, ny, nz);
      }
      // Правая скала
      for (let c = 0; c < RIGHT_X.length; c++) {
        const lat = RIGHT_X[c];
        setV(cliff, r, c, x + rx * lat, y + terrainHeight(s, lat), z + rz * lat,
          (lat - EDGE) / 9, s / 9, nx, ny, nz);
      }
      // Обочины
      setV(shoulderL, r, 0, x - rx * EDGE, y - 0.04, z - rz * EDGE, -EDGE / 4, s / 4, nx, ny, nz);
      setV(shoulderL, r, 1, x - rx * HW, y - 0.04, z - rz * HW, -HW / 4, s / 4, nx, ny, nz);
      setV(shoulderR, r, 0, x + rx * HW, y - 0.04, z + rz * HW, HW / 4, s / 4, nx, ny, nz);
      setV(shoulderR, r, 1, x + rx * EDGE, y - 0.04, z + rz * EDGE, EDGE / 4, s / 4, nx, ny, nz);

      // Бетонный барьер справа
      const wOff = EDGE + 0.30, wh = 0.92, vWall = s / 4;
      setV(wall, r, 0, x + rx * wOff, y, z + rz * wOff, 0, vWall);
      setV(wall, r, 1, x + rx * wOff, y + wh, z + rz * wOff, 0.35, vWall);
      setV(wall, r, 2, x + rx * (wOff + 0.42), y, z + rz * (wOff + 0.42), 0, vWall);
      setV(wall, r, 3, x + rx * (wOff + 0.42), y + wh, z + rz * (wOff + 0.42), 0.35, vWall);

      // Отбойник слева
      const gOff = -(EDGE + 0.35);
      setV(guard, r, 0, x + rx * gOff, y + 0.42, z + rz * gOff, 0, vRoad);
      setV(guard, r, 1, x + rx * gOff, y + 0.68, z + rz * gOff, 1, vRoad);

      // Столбики каждые 10 м
      if (postIdx < maxPosts && r % 1 === 0) {
        const lat = EDGE + 0.52;
        dummy.position.set(x + rx * lat, y + 0.39, z + rz * lat);
        dummy.rotation.set(0, p.heading, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        this.posts.setMatrixAt(postIdx++, dummy.matrix);
      }

      // Сосны на левом склоне (детерминированно по s, без «прыжков»)
      const treeSlots = Math.min(4, Math.ceil(this.quality.treesPerChunk / 2));
      for (let k = 0; k < treeSlots && treeIdx < maxTrees; k++) {
        const ts = s + k * (STEP / treeSlots);
        const seed = Math.floor(ts / 3) * 3.7 + k * 19.3;
        if (hash(seed) < 0.45) continue;
        const tp = sampleRoad(ts);
        const lat = -EDGE - 6 - hash(seed + 1.1) * 32;
        const scale = 0.85 + hash(seed + 2.1) * 0.9;
        dummy.position.set(tp.x + tp.rx * lat, tp.y + terrainHeight(ts, lat) - 0.2, tp.z + tp.rz * lat);
        dummy.rotation.set(0, hash(seed + 4.7) * 6.283, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        this.pines.setMatrixAt(treeIdx, dummy.matrix);
        this.trunks.setMatrixAt(treeIdx, dummy.matrix);
        treeIdx++;
      }
    }
    for (const geo of Object.values(this.geos)) finish(geo);
    for (let k = treeIdx; k < maxTrees; k++) {
      dummy.position.set(0, -9999, 0); dummy.scale.setScalar(0.0001); dummy.updateMatrix();
      this.pines.setMatrixAt(k, dummy.matrix);
      this.trunks.setMatrixAt(k, dummy.matrix);
    }
    this.pines.instanceMatrix.needsUpdate = true;
    this.trunks.instanceMatrix.needsUpdate = true;
    this.posts.instanceMatrix.needsUpdate = true;

    const base = sampleRoad(playerS);
    this.sky.position.set(base.x, base.y, base.z);
    this.ground.position.set(base.x, base.y - 11.5, base.z);
    this.rings.position.set(base.x, base.y * 0.2, base.z);
    if (carPos) {
      this.sunLight.position.set(
        carPos.x + this.sunOffset.x,
        carPos.y + this.sunOffset.y,
        carPos.z + this.sunOffset.z
      );
      this.sunLight.target.position.copy(carPos);
      this.sunLight.target.updateMatrixWorld();
    }
  }

  dispose() {
    this.parent.remove(this.root);
    const geos = new Set(), mats = new Set();
    this.root.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => mats.add(m));
        else mats.add(o.material);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }
}
