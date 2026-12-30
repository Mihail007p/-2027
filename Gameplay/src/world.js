// Горное окружение: небо с облаками, снежные хребты, скалы, лес, бетонные барьеры
import * as THREE from '../vendor/three.module.js?v=15';
import { ROAD, COLORS } from './config.js?v=15';
import { sampleRoad, terrainHeight } from './road.js?v=15';
import { createAsphaltTexture } from './textures.js?v=15';

const L = ROAD.chunkLength;
const SUB = ROAD.subStep;
const ROWS = L / SUB + 1;
const HW = ROAD.halfWidth;
const SH = ROAD.shoulder;
const EDGE = HW + SH;

// Колонки поперечника рельефа (м от центра дороги)
const TERRAIN_X = [-78, -34, -14, -EDGE, EDGE, 9, 20, 78];
const TCOLS = TERRAIN_X.length;

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function ribbon(cols) {
  const geo = new THREE.BufferGeometry();
  const count = ROWS * cols;
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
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

function setV(geo, row, col, x, y, z, u = 0, v = 0, nx = 0, ny = 1, nz = 0, cr = 1, cg = 1, cb = 1) {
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

function tint(geo, r, g, b) {
  const count = geo.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const y = geo.attributes.position.getY(i);
    const k = Math.max(0.75, Math.min(1.18, 0.85 + y * 0.045));
    arr[i * 3] = r * k; arr[i * 3 + 1] = g * k; arr[i * 3 + 2] = b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Объединяет несколько неиндексированных геометрий с цветами вершин */
function mergeTinted(parts) {
  const geos = parts.map((p) => (p.geo.index ? p.geo.toNonIndexed() : p.geo));
  let total = 0;
  for (const g of geos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let off = 0;
  geos.forEach((g, k) => {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, off * 3);
    nor.set(g.attributes.normal.array, off * 3);
    const [r, gr, b] = parts[k].color;
    for (let i = 0; i < n; i++) {
      const shade = 0.88 + Math.min(0.25, Math.max(0, g.attributes.position.getY(i) * 0.03));
      col[(off + i) * 3] = r * shade;
      col[(off + i) * 3 + 1] = gr * shade;
      col[(off + i) * 3 + 2] = b * shade;
    }
    off += n;
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

function makePineGeometry() {
  const trunk = new THREE.CylinderGeometry(0.14, 0.24, 2.4, 6);
  trunk.translate(0, 1.2, 0);
  const t1 = new THREE.ConeGeometry(2.1, 4.0, 7); t1.translate(0, 3.6, 0);
  const t2 = new THREE.ConeGeometry(1.65, 3.6, 7); t2.translate(0, 5.4, 0);
  const t3 = new THREE.ConeGeometry(1.1, 3.0, 7); t3.translate(0, 7.2, 0);
  return mergeTinted([
    { geo: trunk, color: [0.28, 0.20, 0.13] },
    { geo: t1, color: [0.11, 0.25, 0.11] },
    { geo: t2, color: [0.14, 0.30, 0.13] },
    { geo: t3, color: [0.18, 0.36, 0.16] },
  ]);
}

export class World {
  constructor(scene, renderer, quality) {
    this.parent = scene;
    this.root = new THREE.Group();
    this.parent.add(this.root);
    this.quality = quality;
    this.chunks = [];
    this.samples = Array.from({ length: ROWS }, () => sampleRoad(0));

    const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    this.asphaltTex = createAsphaltTexture(aniso);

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
      uniforms: {
        top: { value: new THREE.Color(COLORS.skyTop) },
        horizon: { value: new THREE.Color(COLORS.skyHorizon) },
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
        void main(){
          float h = clamp(vDir.y, -0.2, 1.0);
          vec3 c = mix(horizon, top, smoothstep(0.0, 0.62, h));
          vec2 uv = vDir.xz / max(0.14, vDir.y + 0.22) * 1.1;
          float n = noise(uv * 1.7) * 0.58 + noise(uv * 3.6) * 0.28 + noise(uv * 7.2) * 0.14;
          float cloud = smoothstep(0.56, 0.80, n) * smoothstep(0.03, 0.24, h);
          c = mix(c, vec3(0.97, 0.98, 1.0), cloud * 0.82);
          float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 220.0);
          c += vec3(1.0, 0.96, 0.84) * sun * 0.65;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(980, 24, 16), mat);
    this.sky.frustumCulled = false;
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

  /** Два кольца гор: дальние снежные вершины и ближние скалистые хребты */
  buildMountainRings() {
    this.rings = new THREE.Group();
    const addRing = (radius, baseH, amp, seed, snowLine, haze) => {
      const segs = 96, rows = 6;
      const pos = [], col = [], idx = [];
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
          const snow = Math.max(0, Math.min(1, (y - snowLine) / 28));
          const rock = 0.32 + hash(i + j * 7 + seed) * 0.10;
          const mr = rock * (1 - snow) + 0.94 * snow;
          const mg = rock * 1.03 * (1 - snow) + 0.96 * snow;
          const mb = rock * 1.15 * (1 - snow) + 0.99 * snow;
          // Атмосферная дымка для глубины
          col.push(
            mr * (1 - haze) + 0.68 * haze,
            mg * (1 - haze) + 0.80 * haze,
            mb * (1 - haze) + 0.92 * haze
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
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
        vertexColors: true, flatShading: true, fog: false, side: THREE.DoubleSide,
      }));
      mesh.frustumCulled = false;
      this.rings.add(mesh);
    };
    addRing(820, 120, 175, 3.1, 115, 0.38);   // дальние снежные вершины
    addRing(560, 45, 85, 11.7, 220, 0.18);    // ближние тёмные хребты
    this.root.add(this.rings);
  }

  buildMaterials() {
    this.pineGeo = makePineGeometry();
    this.mats = {
      road: new THREE.MeshPhongMaterial({ map: this.asphaltTex, specular: 0x403c38, shininess: 26 }),
      terrain: new THREE.MeshLambertMaterial({ vertexColors: true }),
      concrete: new THREE.MeshLambertMaterial({ color: 0xb6b9b8 }),
      guard: new THREE.MeshLambertMaterial({ color: 0x9ba3ab, side: THREE.DoubleSide }),
      pine: new THREE.MeshLambertMaterial({ vertexColors: true }),
    };
  }

  buildChunkPool() {
    const barrierGeo = new THREE.BoxGeometry(0.42, 0.86, L + 0.2);
    const postGeo = new THREE.BoxGeometry(0.12, 0.78, 0.12);

    for (let i = 0; i < this.quality.chunks; i++) {
      const group = new THREE.Group();

      const road = ribbon(2);
      const roadMesh = new THREE.Mesh(road, this.mats.road);
      roadMesh.receiveShadow = true;
      group.add(roadMesh);

      const terrain = ribbon(TCOLS);
      const tColors = new Float32Array(ROWS * TCOLS * 3);
      terrain.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
      const terrainMesh = new THREE.Mesh(terrain, this.mats.terrain);
      terrainMesh.receiveShadow = true;
      group.add(terrainMesh);

      // Бетонный барьер справа (сегменты по SUB для повторения кривизны)
      const wall = ribbon(4);
      group.add(new THREE.Mesh(wall, this.mats.concrete));

      // Металлический отбойник слева
      const guard = ribbon(2);
      group.add(new THREE.Mesh(guard, this.mats.guard));

      const posts = new THREE.InstancedMesh(postGeo, this.mats.concrete, 4);
      group.add(posts);

      const trees = this.quality.treesPerChunk;
      const pines = new THREE.InstancedMesh(this.pineGeo, this.mats.pine, trees);
      group.add(pines);

      this.root.add(group);
      this.chunks.push({
        group, road, terrain, wall, guard, posts, pines, index: -99999,
      });
    }
  }

  assignChunk(chunk, index) {
    const s0 = index * L;
    for (let r = 0; r <= ROWS - 1; r++) {
      const s = s0 + r * SUB;
      const p = sampleRoad(s, this.samples[r]);
      const { x, y, z, rx, rz, fx, fz, slope } = p;
      const inv = 1 / Math.hypot(1, slope);
      const nx = -fx * slope * inv, ny = inv, nz = -fz * slope * inv;
      const v = s / 20;

      // Асфальт
      setV(chunk.road, r, 0, x - rx * HW, y, z - rz * HW, 0, v, nx, ny, nz);
      setV(chunk.road, r, 1, x + rx * HW, y, z + rz * HW, 1, v, nx, ny, nz);

      // Рельеф: трава слева, скала справа
      for (let c = 0; c < TCOLS; c++) {
        const lat = TERRAIN_X[c];
        const h = terrainHeight(s, lat);
        let cr, cg, cb;
        if (lat < -EDGE) {
          const dry = hash(s * 0.02 + c * 3.1);
          cr = 0.18 + dry * 0.16; cg = 0.31 + dry * 0.10; cb = 0.13 + dry * 0.06;
        } else if (lat > EDGE) {
          const shade = hash(s * 0.03 + c * 5.7);
          cr = 0.36 + shade * 0.15; cg = 0.35 + shade * 0.13; cb = 0.32 + shade * 0.11;
        } else {
          cr = 0.34; cg = 0.33; cb = 0.30; // gravel
        }
        setV(chunk.terrain, r, c, x + rx * lat, y + h, z + rz * lat,
          c / (TCOLS - 1), v, 0, 1, 0, cr, cg, cb);
      }

      // Бетонная стена справа (две вертикальные ленты в одной геометрии)
      const wOff = EDGE + 0.30;
      const wh = 0.92;
      setV(chunk.wall, r, 0, x + rx * wOff, y, z + rz * wOff, 0, v);
      setV(chunk.wall, r, 1, x + rx * wOff, y + wh, z + rz * wOff, 1, v);
      setV(chunk.wall, r, 2, x + rx * (wOff + 0.42), y, z + rz * (wOff + 0.42), 0, v);
      setV(chunk.wall, r, 3, x + rx * (wOff + 0.42), y + wh, z + rz * (wOff + 0.42), 1, v);

      // Отбойник слева
      const gOff = -(EDGE + 0.35);
      setV(chunk.guard, r, 0, x + rx * gOff, y + 0.42, z + rz * gOff, 0, v);
      setV(chunk.guard, r, 1, x + rx * gOff, y + 0.68, z + rz * gOff, 1, v);
    }

    for (const geo of [chunk.road, chunk.terrain, chunk.wall, chunk.guard]) {
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true;
      if (geo.attributes.color) geo.attributes.color.needsUpdate = true;
      geo.computeBoundingSphere();
    }

    // Точные нормали рельефа для объёмного освещения скал
    chunk.terrain.computeVertexNormals();
    chunk.terrain.attributes.normal.needsUpdate = true;

    // Стойки бетонного барьера
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 4; i++) {
      const sPost = s0 + 5 + i * 10;
      const p = sampleRoad(sPost);
      const off = EDGE + 0.52;
      dummy.position.set(p.x + p.rx * off, p.y + 0.45, p.z + p.rz * off);
      dummy.rotation.set(0, p.heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      chunk.posts.setMatrixAt(i, dummy.matrix);
    }
    chunk.posts.instanceMatrix.needsUpdate = true;

    // Сосны: гуще слева на склоне, редко на уступах справа
    const count = this.quality.treesPerChunk;
    for (let i = 0; i < count; i++) {
      const seed = index * 41 + i * 13;
      const s = s0 + hash(seed + 1) * L;
      const left = hash(seed + 2) < 0.74;
      const side = left ? -1 : 1;
      const dist = left ? (EDGE + 4 + hash(seed + 3) * 52) : (EDGE + 13 + hash(seed + 3) * 30);
      const lat = side * dist;
      const p = sampleRoad(s);
      const sc = 0.68 + hash(seed + 4) * 0.85;
      dummy.position.set(p.x + p.rx * lat, p.y + terrainHeight(s, lat) - 0.2, p.z + p.rz * lat);
      dummy.rotation.set(0, hash(seed + 5) * 6.28, 0);
      dummy.scale.set(sc, sc * (0.9 + hash(seed + 6) * 0.3), sc);
      dummy.updateMatrix();
      chunk.pines.setMatrixAt(i, dummy.matrix);
    }
    chunk.pines.instanceMatrix.needsUpdate = true;
    chunk.index = index;
  }

  update(playerS, carPos = null) {
    const first = Math.floor((playerS - L * 1.5) / L);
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
    this.asphaltTex.dispose();
  }
}
