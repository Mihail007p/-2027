// Мир APEX DRIVE: текстурированные дорога, склоны, скалы, барьер, сосны и горы.
// Все поверхности используют заранее загруженные PNG-текстуры (без пустых сэмплеров).
import * as THREE from '../vendor/three.module.js?v=17';
import { ROAD, COLORS } from './config.js?v=17';
import { sampleRoad, terrainHeight } from './road.js?v=17';

const L = ROAD.chunkLength;
const SUB = ROAD.subStep;
const ROWS = L / SUB + 1;
const HW = ROAD.halfWidth;
const SH = ROAD.shoulder;
const EDGE = HW + SH;

// Поперечник: левый лесной склон, обочины, правая скала
const LEFT_X = [-78, -42, -22, -12, -EDGE];
const RIGHT_X = [EDGE, 9, 20, 44, 78];

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function ribbon(cols, withColor = false) {
  const geo = new THREE.BufferGeometry();
  const count = ROWS * cols;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  if (withColor) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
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

function setV(geo, row, col, x, y, z, u, v, nx = 0, ny = 1, nz = 0, cr = 1, cg = 1, cb = 1) {
  const cols = geo.userData.cols;
  const i = row * cols + col;
  const p = geo.attributes.position.array;
  const n = geo.attributes.normal.array;
  const t = geo.attributes.uv.array;
  p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
  n[i * 3] = nx; n[i * 3 + 1] = ny; n[i * 3 + 2] = nz;
  t[i * 2] = u; t[i * 2 + 1] = v;
  if (geo.attributes.color) {
    const c = geo.attributes.color.array;
    c[i * 3] = cr; c[i * 3 + 1] = cg; c[i * 3 + 2] = cb;
  }
}

function makePineFoliage() {
  // Три яруса хвои, текстура хвои накладывается через UV конусов
  const parts = [];
  const tiers = [
    { r: 2.2, h: 4.2, y: 3.4 },
    { r: 1.75, h: 3.8, y: 5.3 },
    { r: 1.2, h: 3.2, y: 7.1 },
  ];
  for (const t of tiers) {
    const g = new THREE.ConeGeometry(t.r, t.h, 8, 1, false);
    g.translate(0, t.y, 0);
    parts.push(g);
  }
  // Объединяем неиндексированные геометрии с UV
  let vCount = 0, iCount = 0;
  for (const g of parts) { vCount += g.attributes.position.count; iCount += g.index.count; }
  const pos = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const idx = new Uint16Array(iCount);
  let vo = 0, io = 0;
  for (const g of parts) {
    const p = g.attributes.position.array, u = g.attributes.uv.array, ix = g.index.array;
    pos.set(p, vo * 3);
    uv.set(u, vo * 2);
    for (let k = 0; k < ix.length; k++) idx[io + k] = ix[k] + vo;
    vo += g.attributes.position.count;
    io += ix.length;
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
    this.chunks = [];

    this.buildSky();
    this.buildLights(renderer);
    this.buildMountainRings();
    this.buildMaterials();
    this.buildChunkPool();
    this.update(0);
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      depthTest: false, depthWrite: false,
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

    // Страховочная текстурированная земля: исключает просвечивание неба под чанками
    const groundGeo = new THREE.PlaneGeometry(1800, 1800);
    groundGeo.rotateX(-Math.PI / 2);
    const uv = groundGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 120, uv.getY(i) * 120);
    this.ground = new THREE.Mesh(groundGeo, this.mats ? this.mats.grass : new THREE.MeshLambertMaterial({ map: this.textures.grass }));
    this.ground.frustumCulled = false;
    this.ground.renderOrder = -100;
    this.root.add(this.ground);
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

  /** Два кольца гор: дальние заснеженные вершины и ближние скалистые хребты */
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
          const mr = shade * (1 - snow) + 1.0 * snow;
          const mg = shade * (1 - snow) + 1.0 * snow;
          const mb = shade * (1 - snow) + 1.0 * snow;
          col.push(
            mr * (1 - haze) + 0.72 * haze,
            mg * (1 - haze) + 0.82 * haze,
            mb * (1 - haze) + 0.94 * haze
          );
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
    this.pineFoliageGeo = makePineFoliage();
    this.trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 2.6, 6);
    this.trunkGeo.translate(0, 1.3, 0);
    this.mats = {
      road: new THREE.MeshLambertMaterial({ map: t.asphalt }),
      grass: new THREE.MeshLambertMaterial({ map: t.grass }),
      rock: new THREE.MeshLambertMaterial({ map: t.rock }),
      concrete: new THREE.MeshLambertMaterial({ map: t.concrete }),
      guard: new THREE.MeshLambertMaterial({ color: 0xa8b0b8 }),
      pine: new THREE.MeshLambertMaterial({ map: t.pine, color: 0xdff0d8 }),
      trunk: new THREE.MeshLambertMaterial({ color: 0x6b4c32 }),
    };
  }

  buildChunkPool() {
    const barrierGeo = new THREE.BoxGeometry(0.42, 0.86, L + 0.2);
    const postGeo = new THREE.BoxGeometry(0.12, 0.78, 0.12);

    for (let i = 0; i < this.quality.chunks; i++) {
      const group = new THREE.Group();

      // Асфальт: UV 0..1 поперёк (краевые и центральная линии на текстуре)
      const road = ribbon(2);
      const roadMesh = new THREE.Mesh(road, this.mats.road);
      roadMesh.receiveShadow = true;
      group.add(roadMesh);

      // Левый травянистый склон и правая скала — раздельные материалы с текстурами
      const grass = ribbon(LEFT_X.length);
      const grassMesh = new THREE.Mesh(grass, this.mats.grass);
      grassMesh.receiveShadow = true;
      group.add(grassMesh);

      const cliff = ribbon(RIGHT_X.length);
      const cliffMesh = new THREE.Mesh(cliff, this.mats.rock);
      cliffMesh.receiveShadow = true;
      group.add(cliffMesh);

      // Обочины (щебень/гравий)
      const shoulderL = ribbon(2);
      const shoulderR = ribbon(2);
      group.add(new THREE.Mesh(shoulderL, this.mats.rock));
      group.add(new THREE.Mesh(shoulderR, this.mats.rock));

      // Бетонный барьер справа
      const wall = ribbon(4);
      group.add(new THREE.Mesh(wall, this.mats.concrete));

      // Металлический отбойник слева
      const guard = ribbon(2);
      group.add(new THREE.Mesh(guard, this.mats.guard));

      const posts = new THREE.InstancedMesh(postGeo, this.mats.concrete, 4);
      group.add(posts);

      const trees = this.quality.treesPerChunk;
      const pines = new THREE.InstancedMesh(this.pineFoliageGeo, this.mats.pine, trees);
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.mats.trunk, trees);
      group.add(pines, trunks);

      group.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      this.root.add(group);
      this.chunks.push({
        group, road, grass, cliff, shoulderL, shoulderR, wall, guard,
        posts, pines, trunks, index: -99999,
      });
    }
  }

  assignChunk(chunk, index) {
    const s0 = index * L;
    const trees = this.quality.treesPerChunk;
    const dummy = new THREE.Object3D();
    let treeCount = 0;

    for (let r = 0; r <= ROWS - 1; r++) {
      const s = s0 + r * SUB;
      const p = sampleRoad(s);
      const { x, y, z, rx, rz, fx, fz, slope } = p;
      const inv = 1 / Math.hypot(1, slope);
      const nx = -fx * slope * inv, ny = inv, nz = -fz * slope * inv;
      const vRoad = s / 20;

      // Асфальт: полная ширина = 1 текстура (разметка по краям и центр)
      setV(chunk.road, r, 0, x - rx * HW, y, z - rz * HW, 0, vRoad, nx, ny, nz);
      setV(chunk.road, r, 1, x + rx * HW, y, z + rz * HW, 1, vRoad, nx, ny, nz);

      // Левый склон (трава), texel ≈ 10 м
      for (let c = 0; c < LEFT_X.length; c++) {
        const lat = LEFT_X[c];
        const h = terrainHeight(s, lat);
        setV(chunk.grass, r, c, x + rx * lat, y + h, z + rz * lat,
          (lat + EDGE) / 10, s / 10, nx, ny, nz);
      }

      // Правая скала (порода), texel ≈ 9 м
      for (let c = 0; c < RIGHT_X.length; c++) {
        const lat = RIGHT_X[c];
        const h = terrainHeight(s, lat);
        setV(chunk.cliff, r, c, x + rx * lat, y + h, z + rz * lat,
          (lat - EDGE) / 9, s / 9, nx, ny, nz);
      }

      // Обочины
      for (const [geo, latA, latB] of [
        [chunk.shoulderL, -EDGE, -HW],
        [chunk.shoulderR, HW, EDGE],
      ]) {
        setV(geo, r, 0, x + rx * latA, y - 0.04, z + rz * latA, latA / 4, s / 4, nx, ny, nz);
        setV(geo, r, 1, x + rx * latB, y - 0.04, z + rz * latB, latB / 4, s / 4, nx, ny, nz);
      }

      // Бетонная стена справа (панели по 4 м)
      const wOff = EDGE + 0.30, wh = 0.92, vWall = s / 4;
      setV(chunk.wall, r, 0, x + rx * wOff, y, z + rz * wOff, 0, vWall);
      setV(chunk.wall, r, 1, x + rx * wOff, y + wh, z + rz * wOff, 0.35, vWall);
      setV(chunk.wall, r, 2, x + rx * (wOff + 0.42), y, z + rz * (wOff + 0.42), 0, vWall);
      setV(chunk.wall, r, 3, x + rx * (wOff + 0.42), y + wh, z + rz * (wOff + 0.42), 0.35, vWall);

      // Отбойник слева
      const gOff = -(EDGE + 0.35);
      setV(chunk.guard, r, 0, x + rx * gOff, y + 0.42, z + rz * gOff, 0, vRoad);
      setV(chunk.guard, r, 1, x + rx * gOff, y + 0.68, z + rz * gOff, 1, vRoad);

      // Сосны на левом лесном склоне
      if (r % 4 === 0 && treeCount < trees) {
        const seed = s * 0.37 + index * 11.3;
        const lat = -EDGE - 7 - hash(seed) * 34;
        const scale = 0.85 + hash(seed + 2.1) * 0.85;
        dummy.position.set(x + rx * lat, y + terrainHeight(s, lat) - 0.2, z + rz * lat);
        dummy.rotation.set(0, hash(seed + 4.7) * 6.283, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        chunk.pines.setMatrixAt(treeCount, dummy.matrix);
        chunk.trunks.setMatrixAt(treeCount, dummy.matrix);
        treeCount++;
      }
    }
    for (let k = treeCount; k < trees; k++) {
      dummy.scale.setScalar(0.0001);
      dummy.position.set(0, -9999, 0);
      dummy.updateMatrix();
      chunk.pines.setMatrixAt(k, dummy.matrix);
      chunk.trunks.setMatrixAt(k, dummy.matrix);
    }
    chunk.pines.instanceMatrix.needsUpdate = true;
    chunk.trunks.instanceMatrix.needsUpdate = true;
    chunk.pines.count = trees;
    chunk.trunks.count = trees;

    // Столбики барьера
    for (let k = 0; k < 4; k++) {
      const s = s0 + k * 10 + 5;
      const p = sampleRoad(s);
      const lat = EDGE + 0.52;
      dummy.position.set(p.x + p.rx * lat, p.y + 0.39, p.z + p.rz * lat);
      dummy.rotation.set(0, p.heading, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      chunk.posts.setMatrixAt(k, dummy.matrix);
    }
    chunk.posts.instanceMatrix.needsUpdate = true;

    for (const geo of [chunk.road, chunk.grass, chunk.cliff,
      chunk.shoulderL, chunk.shoulderR, chunk.wall, chunk.guard]) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true;
      geo.computeBoundingSphere();
    }
    chunk.index = index;
  }

  update(playerS, carPos = null) {
    const first = Math.floor((playerS - L * 2.0) / L);
    const last = first + this.quality.chunks - 1;
    let maxIndex = first - 1;
    for (const c of this.chunks) {
      if (c.index >= first && c.index <= last && c.index > maxIndex) maxIndex = c.index;
    }
    for (const c of this.chunks) {
      if (c.index < first || c.index > last) {
        maxIndex += 1;
        this.assignChunk(c, maxIndex);
      }
    }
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
