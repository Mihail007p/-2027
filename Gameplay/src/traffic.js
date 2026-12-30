// Поток машин на горной трассе: перестроения, дистанция, события обгона
import * as THREE from '../vendor/three.module.js?v=17';
import { createCar } from './car.js?v=17';
import { ROAD } from './config.js?v=17';
import { sampleRoad, laneCenter } from './road.js?v=17';

const PALETTE = [0xd6dbe2, 0x212a35, 0x2e5c8a, 0x8c929a, 0x1a1e24, 0xb9c2cc, 0x36414d];
const tmp = {};

export class Traffic {
  constructor(scene, maxCount) {
    this.parent = scene;
    this.root = new THREE.Group();
    this.parent.add(this.root);
    this.cars = [];
    for (let i = 0; i < maxCount; i++) {
      const car = createCar({ color: PALETTE[i % PALETTE.length], lowDetail: true });
      car.group.visible = false;
      this.root.add(car.group);
      this.cars.push({
        mesh: car, active: false, s: 0, lateral: 0, targetLateral: 0,
        speed: 30, baseSpeed: 30, lane: 0, laneTimer: 6,
        nearMissed: false, overtaken: false, hitCooldown: 0,
      });
    }
    this.spawnTimer = 0;
  }

  reset(playerS) {
    for (const c of this.cars) {
      c.active = false;
      c.mesh.group.visible = false;
    }
    for (let i = 0; i < Math.min(4, this.cars.length); i++) {
      this.spawn(playerS + 120 + i * 110 + Math.random() * 40, playerS, 80);
    }
  }

  spawn(s, playerS, minGap = 170) {
    const c = this.cars.find((x) => !x.active);
    if (!c) return;
    const lane = Math.floor(Math.random() * ROAD.lanes);
    const slow = Math.random() < 0.3;
    c.active = true;
    c.s = Math.max(s, playerS + minGap);
    c.lane = lane;
    c.lateral = laneCenter(lane);
    c.targetLateral = c.lateral;
    c.baseSpeed = slow ? 23 + Math.random() * 8 : 33 + Math.random() * 15;
    c.speed = c.baseSpeed;
    c.laneTimer = 7 + Math.random() * 10;
    c.nearMissed = false;
    c.overtaken = false;
    c.hitCooldown = 0;
    c.mesh.group.visible = true;
    c.mesh.setBraking(false);
  }

  update(dt, playerS) {
    this.spawnTimer += dt;
    if (this.spawnTimer > 1.7) {
      this.spawnTimer = 0;
      if (Math.random() < 0.85) this.spawn(playerS + 460 + Math.random() * 180, playerS);
    }

    for (const c of this.cars) {
      if (!c.active) continue;
      if (c.s < playerS - 90 || c.s > playerS + 820) {
        c.active = false;
        c.mesh.group.visible = false;
        continue;
      }
      if (c.hitCooldown > 0) c.hitCooldown -= dt;

      c.laneTimer -= dt;
      if (c.laneTimer <= 0) {
        c.laneTimer = 8 + Math.random() * 11;
        const next = 1 - c.lane;
        const blocked = this.cars.some((o) =>
          o !== c && o.active && Math.abs(o.s - c.s) < 36 &&
          (o.lane === next || Math.abs(o.targetLateral - laneCenter(next)) < 2.5)
        );
        if (!blocked) {
          c.lane = next;
          c.targetLateral = laneCenter(next);
        }
      }
      const diff = c.targetLateral - c.lateral;
      c.lateral += Math.sign(diff) * Math.min(Math.abs(diff), 2.0 * dt);

      let desired = c.baseSpeed;
      let braking = false;
      for (const o of this.cars) {
        if (o === c || !o.active) continue;
        const gap = o.s - c.s;
        if (gap > 0 && gap < 48 && Math.abs(o.lateral - c.lateral) < 2.6 && o.speed < desired) {
          desired = Math.max(10, o.speed - (gap < 18 ? 7 : 0));
          braking = true;
        }
      }
      c.speed += Math.sign(desired - c.speed) * Math.min(Math.abs(desired - c.speed), 8 * dt);
      c.mesh.setBraking(braking);
      c.s += c.speed * dt;

      const p = sampleRoad(c.s, tmp);
      c.mesh.group.position.set(p.x + p.rx * c.lateral, p.y, p.z + p.rz * c.lateral);
      c.mesh.group.rotation.order = 'YXZ';
      c.mesh.group.rotation.set(-Math.atan(p.slope) * 0.9, p.heading, 0);
      c.mesh.spinWheels(c.speed * dt);
    }
  }

  checkInteractions(playerS, playerLateral, playerSpeed) {
    const events = [];
    for (const c of this.cars) {
      if (!c.active) continue;
      const ds = c.s - playerS;
      const dl = Math.abs(c.lateral - playerLateral);
      if (Math.abs(ds) < 4.4 && dl < 1.85 && c.hitCooldown <= 0) {
        c.hitCooldown = 1.5;
        events.push({ type: 'crash', car: c, impact: Math.abs(playerSpeed - c.speed) });
        continue;
      }
      if (!c.nearMissed && Math.abs(ds) < 5.5 && dl >= 1.85 && dl < 3.6 && playerSpeed > c.speed + 5) {
        c.nearMissed = true;
        events.push({ type: 'nearMiss', car: c });
      }
      if (!c.overtaken && ds < -3.5) {
        c.overtaken = true;
        events.push({ type: 'overtake', car: c, nearMissed: c.nearMissed });
      }
    }
    return events;
  }

  /** Ближайшая машина впереди — для маркера дистанции на дороге */
  nearestAhead(playerS, playerLateral) {
    let best = null;
    for (const c of this.cars) {
      if (!c.active) continue;
      const ds = c.s - playerS;
      if (ds < 8 || ds > 160) continue;
      if (Math.abs(c.lateral - playerLateral) > 3.6) continue;
      if (!best || ds < best.ds) best = { ds, car: c };
    }
    return best;
  }

  dispose() {
    this.parent.remove(this.root);
    const geos = new Set();
    this.root.traverse((o) => { if (o.geometry) geos.add(o.geometry); });
    geos.forEach((g) => g.dispose());
  }
}
