// Частицы (искры, дым) и тряска камеры
import * as THREE from '../vendor/three.module.js?v=18';
import { createGlowTexture } from './textures.js?v=18';

export class Effects {
  constructor(scene, maxParticles = 28) {
    this.scene = scene;
    this.pool = [];
    const tex = createGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      scene.add(sprite);
      this.pool.push({ sprite, life: 0, maxLife: 1, vel: new THREE.Vector3(), grow: 1, baseSize: 0.5 });
    }
    this.cursor = 0;
    this.shake = 0;
  }

  emit(pos, opts = {}) {
    const p = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;
    const {
      color = 0xffa040, size = 0.5, life = 0.5,
      vx = 0, vy = 1, vz = 0, grow = 1.5, additive = true,
    } = opts;
    p.sprite.position.copy(pos);
    p.sprite.material.color.setHex(color);
    p.sprite.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.sprite.material.opacity = 0.92;
    p.sprite.scale.set(size, size, 1);
    p.sprite.visible = true;
    p.life = life;
    p.maxLife = life;
    p.vel.set(vx, vy, vz);
    p.grow = grow;
    p.baseSize = size;
  }

  burstSparks(pos, count = 14) {
    for (let i = 0; i < count; i++) {
      this.emit(pos, {
        color: i % 3 ? 0xffa832 : 0xfff0b0,
        size: 0.2 + Math.random() * 0.22,
        life: 0.26 + Math.random() * 0.32,
        vx: (Math.random() - 0.5) * 11,
        vy: 2 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 11,
        grow: 0.2,
      });
    }
    this.shake = Math.max(this.shake, 0.8);
  }

  smoke(pos, count = 1) {
    for (let i = 0; i < count; i++) {
      this.emit(pos, {
        color: 0xc8c4bc, size: 0.45, life: 0.65,
        vx: (Math.random() - 0.5) * 1.5, vy: 1 + Math.random(),
        vz: (Math.random() - 0.5) * 1.5 - 1.5,
        grow: 2.4, additive: false,
      });
    }
  }

  update(dt) {
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sprite.visible = false; continue; }
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.y -= 4.5 * dt;
      const t = 1 - p.life / p.maxLife;
      p.sprite.material.opacity = Math.max(0, (1 - t) * 0.9);
      const s = p.baseSize * (1 + t * p.grow);
      p.sprite.scale.set(s, s, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 2.3);
  }
}
