import * as THREE from 'three';
import { PART, noteOf } from '../core/parts';
import { SIZE, World, type Brick } from '../core/grid';
import { COLOR3, basePoint, matrixOf } from '../render/bricks';
import { THEMES } from '../render/stage';
import type { Game } from '../game';
import { Drive } from './drive';
import { Friend } from './friend';

const RADIUS = 0.36, TALL = 1.35, SPEED = 6.2;
export const GEMS = 8;

interface Tumble { b: Brick; h: number; pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; rest: boolean }
interface Ball { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }

/** Exploring: Nub walks, jumps and throws bouncy balls around the child's own world. */
export class PlayMode {
  stick = { x: 0, y: 0 };
  jumpHeld = false;
  found = 0;
  total = 0;
  private keys = new Set<string>();
  private world = new World();
  private pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private safe = new THREE.Vector3();
  private ground = false;
  private late = 0;
  private facing = 0;
  private gems: { o: THREE.Object3D; at: THREE.Vector3 }[] = [];
  private balls: Ball[] = [];
  private tumbling = new Map<number, Tumble>();
  private returning = 0;
  private ride = new THREE.Vector3();
  private gemGeo = new THREE.OctahedronGeometry(0.42);
  private gemMat = new THREE.MeshStandardMaterial({ color: '#ffcb1f', emissive: '#ff9d00', emissiveIntensity: 0.55, roughness: 0.2 });
  private ballGeo = new THREE.SphereGeometry(0.34, 18, 14);

  drive: Drive;
  friend: Friend;
  /** The piece Nub stood on last, so a music tile plays once for each step. */
  private step = 0;

  constructor(private g: Game) { this.drive = new Drive(g); this.friend = new Friend(g); }

  enter() {
    this.world = this.g.world.clone();
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.vel.set(0, 0, 0);
    this.drive.on = false;
    this.drive.near = null;
    this.drive.moved.clear();
    this.g.nub.group.scale.setScalar(1);
    this.pos.copy(this.spawn(this.g.rig.target));
    this.safe.copy(this.pos);
    this.g.nub.group.visible = true;
    this.g.nub.dress(this.g.save.nub.color, this.g.save.nub.hat);
    this.scatter();
    const rig = this.g.rig;
    rig.minPitch = 0.05;
    rig.dist = 10.5; rig.pitch = 0.4;
    rig.target.copy(this.pos).y += 1.4;
    this.facing = rig.yaw + Math.PI;
    this.step = 0;
    this.friend.enter(this.pos, this.facing);
  }

  exit() {
    this.drive.on = false;
    this.g.nub.group.rotation.set(0, 0, 0);
    this.g.nub.group.scale.setScalar(1);
    this.snapBack(true);
    this.friend.exit();
    for (const x of this.gems) this.g.stage.scene.remove(x.o);
    for (const b of this.balls) this.g.stage.scene.remove(b.mesh);
    this.gems = [];
    this.balls = [];
    this.g.nub.group.visible = false;
    this.g.rig.minPitch = 0.08;
  }

  private solid(x: number, y: number, z: number): boolean {
    const b = this.world.brickAt(x, y, z);
    return !!b && PART[b.p].feel !== 'pass';
  }
  /** Room for Nub to stand with feet at half-brick level y. */
  private clear(x: number, y: number, z: number) {
    return !this.solid(x, y, z) && !this.solid(x, y + 1, z) && !this.solid(x, y + 2, z);
  }

  private spawn(t: THREE.Vector3): THREE.Vector3 {
    const cx = Math.round(Math.min(SIZE - 3, Math.max(2, t.x))), cz = Math.round(Math.min(SIZE - 3, Math.max(2, t.z)));
    // The nearest open patch of grass.
    for (let r = 0; r < SIZE; r++)
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) {
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r || x < 1 || z < 1 || x > SIZE - 2 || z > SIZE - 2) continue;
        let ok = true;
        for (let i = -1; i <= 1 && ok; i++) for (let k = -1; k <= 1 && ok; k++) ok = this.clear(x + i, 0, z + k) && !this.world.at(x + i, 4, z + k);
        if (ok) return new THREE.Vector3(x + 0.5, 0, z + 0.5);
      }
    // Every patch is built on: start on the roof instead.
    const hit = this.world.cast(cx + 0.5, 40, cz + 0.5, 0, -1, 0);
    return new THREE.Vector3(cx + 0.5, hit ? (hit.y + 1) / 2 : 0, cz + 0.5);
  }

  /** Hide gems only in places Nub can really get to, by walking the world first. */
  private reachable(): [number, number, number][] {
    const start: [number, number, number] = [Math.floor(this.pos.x), Math.round(this.pos.y * 2), Math.floor(this.pos.z)];
    const seen = new Set([start.join()]);
    const out = [start];
    for (let i = 0; i < out.length && out.length < 9000; i++) {
      const [x, y, z] = out[i];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= SIZE || nz >= SIZE) continue;
        for (let up = 0; up <= 3; up++) {
          if (up && !this.clear(x, y + up, z)) break;
          if (!this.clear(nx, y + up, nz)) continue;
          let ny = y + up;
          while (ny > 0 && !this.solid(nx, ny - 1, nz)) ny--;
          const k = `${nx},${ny},${nz}`;
          if (!seen.has(k)) { seen.add(k); out.push([nx, ny, nz]); }
          break;
        }
      }
    }
    return out;
  }

  private scatter() {
    for (const x of this.gems) this.g.stage.scene.remove(x.o);
    this.gems = [];
    const spots = this.reachable().filter(([x, , z]) => Math.hypot(x - this.pos.x, z - this.pos.z) > 4);
    // Prefer rooftops for some of them, so building tall makes exploring better.
    const high = spots.filter((s) => s[1] >= 2);
    const far = (s: [number, number, number]) => this.gems.every((q) => Math.hypot(q.at.x - s[0], q.at.z - s[2]) > 6);
    for (let tries = 0; tries < 400 && this.gems.length < GEMS; tries++) {
      const from = this.gems.length % 2 && high.length ? high : spots;
      const s = from[Math.floor(Math.random() * from.length)];
      if (!s || (tries < 300 && !far(s))) continue;
      const o = new THREE.Mesh(this.gemGeo, this.gemMat);
      const at = new THREE.Vector3(s[0] + 0.5, s[1] / 2 + 0.75, s[2] + 0.5);
      o.position.copy(at);
      o.castShadow = true;
      this.g.stage.scene.add(o);
      this.gems.push({ o, at });
    }
    this.found = 0;
    this.total = this.gems.length;
    this.g.ui.play();
  }

  private blocked(x: number, y: number, z: number): boolean {
    const y0 = Math.floor(y * 2 + 0.001), y1 = Math.floor((y + TALL) * 2 - 0.001);
    for (let cx = Math.floor(x - RADIUS); cx <= Math.floor(x + RADIUS); cx++)
      for (let cz = Math.floor(z - RADIUS); cz <= Math.floor(z + RADIUS); cz++)
        for (let cy = y0; cy <= y1; cy++) if (this.solid(cx, cy, cz)) return true;
    return false;
  }
  private overLand(): boolean {
    const p = this.pos;
    return p.x > -RADIUS && p.z > -RADIUS && p.x < SIZE + RADIUS && p.z < SIZE + RADIUS;
  }

  private slide(axis: 'x' | 'z', by: number) {
    const p = this.pos, was = p[axis];
    p[axis] += by;
    if (p.y < 0 && this.overLand()) { p[axis] = was; return; }
    if (!this.blocked(p.x, p.y, p.z)) return;
    // Walk up single plates without needing to jump.
    if (this.ground && !this.blocked(p.x, p.y + 0.5, p.z)) { p.y += 0.5; return; }
    p[axis] = was;
  }

  /** Get into the nearest build that can move, or out of the one being driven. */
  hop() {
    const d = this.drive;
    if (d.on) {
      if (!d.park(this.world)) this.snapBack(true);
      this.pos.copy(this.spawn(d.pos));
      this.vel.set(0, 0, 0);
      this.g.nub.group.scale.setScalar(1);
      this.g.rig.dist = 10.5;
      this.g.audio.play('jump');
    } else if (d.near && !this.returning) {
      d.start(this.world);
      this.g.nub.group.scale.setScalar(0.8);
      this.g.rig.dist = 9 + d.size * 1.25;
    } else return;
    document.querySelector('.bubble')?.remove();
    this.g.ui.play();
  }

  jump() {
    if (this.drive.on) { if (this.drive.v.kind !== 'plane') this.g.audio.play('horn'); return; }
    if (this.late > 0) {
      const g = THEMES[this.g.stage.theme].gravity;
      this.vel.y = Math.sqrt(2 * g * (g < 15 ? 3.6 : 2.3));
      this.late = 0;
      this.ground = false;
      this.g.audio.play('jump');
    }
  }

  feed() { if (!this.drive.on) this.friend.feed(this.pos); }

  throwBall() {
    if (this.drive.on) return;
    if (this.balls.length >= 5) { this.g.stage.scene.remove(this.balls[0].mesh); this.balls.shift(); }
    const c = [0, 2, 6, 9][Math.floor(Math.random() * 4)];
    const mesh = new THREE.Mesh(this.ballGeo, new THREE.MeshStandardMaterial({ color: COLOR3[c], roughness: 0.3 }));
    mesh.castShadow = true;
    const dir = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    mesh.position.copy(this.pos).addScaledVector(dir, 0.5).y += 1.1;
    this.g.stage.scene.add(mesh);
    this.balls.push({ mesh, vel: dir.multiplyScalar(17).setY(4), life: 4 });
    this.g.nub.land(0.5);
    this.g.audio.play('throw');
  }

  /** Knock out the pieces around a point, then let anything left hanging fall too. */
  private knock(at: THREE.Vector3, push: THREE.Vector3) {
    if (this.returning) return;
    const before = this.world.floating();
    const hit = new Set<number>();
    for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (let y = -2; y <= 2; y++) {
      const id = this.world.at(Math.floor(at.x) + x, Math.floor(at.y * 2) + y, Math.floor(at.z) + z);
      if (id) hit.add(id);
    }
    if (!hit.size) return;
    const loose = (id: number, k: number) => {
      const b = this.world.remove(id);
      if (!b) return;
      const h = PART[b.p].h / 2;
      const pos = basePoint(b); pos.y += h / 2;
      const away = pos.clone().sub(at).setY(0).normalize();
      this.tumbling.set(id, {
        b, h, pos,
        vel: new THREE.Vector3(push.x * 0.28 * k + away.x * 3 * k, (3 + Math.random() * 5) * k, push.z * 0.28 * k + away.z * 3 * k),
        rot: new THREE.Euler(0, (b.r * Math.PI) / 2, 0),
        spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(11 * k + 1),
        rest: false,
      });
    };
    for (const id of hit) loose(id, 1);
    for (const id of this.world.floating()) if (!before.has(id)) loose(id, 0.25);
    this.g.audio.play('crash');
    this.g.ui.play();
    this.g.learn('fix');
  }
  get broken() { return this.tumbling.size > 0 && !this.returning; }

  /** Everything flies home, because in Snapton nothing stays broken. Builds that were driven away come back too. */
  snapBack(now = false) {
    if (!this.tumbling.size && !this.drive.moved.size) return;
    if (this.drive.on && !now) this.hop();
    // Parked builds join in from wherever they stand.
    for (const id of this.drive.moved) {
      const b = this.world.bricks.get(id);
      if (!b || this.tumbling.has(id)) continue;
      const h = PART[b.p].h / 2, pos = basePoint(b);
      pos.y += h / 2;
      this.tumbling.set(id, { b, h, pos, vel: new THREE.Vector3(), rot: new THREE.Euler(0, (b.r * Math.PI) / 2, 0), spin: new THREE.Vector3(), rest: true });
    }
    for (const t of this.tumbling.values()) t.b = this.g.world.bricks.get(t.b.id) ?? t.b;
    if (now) {
      for (const id of new Set([...this.tumbling.keys(), ...this.drive.moved])) {
        const b = this.g.world.bricks.get(id);
        if (b) this.g.view.pose(id, matrixOf(b));
      }
      this.world = this.g.world.clone();
      this.tumbling.clear();
      this.drive.moved.clear();
      this.returning = 0;
      return;
    }
    this.returning = 0.0001;
    this.g.audio.play('whoosh');
    this.g.ui.play();
  }

  private moveTumbling(dt: number, gravity: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const down = new THREE.Matrix4(), p = new THREE.Vector3();
    if (this.returning) {
      this.returning += dt / 0.7;
      const k = Math.min(1, this.returning) ** 2;
      for (const t of this.tumbling.values()) {
        basePoint(t.b, p).y += t.h / 2;
        p.lerpVectors(t.pos, p, k).y += Math.sin(k * Math.PI) * 2;
        q.setFromEuler(t.rot).slerp(q2.setFromEuler(new THREE.Euler(0, (t.b.r * Math.PI) / 2, 0)), k);
        this.g.view.pose(t.b.id, m.compose(p, q, one).multiply(down.makeTranslation(0, -t.h / 2, 0)));
      }
      if (this.returning >= 1) {
        this.snapBack(true);
        // Nub may be standing where a wall just came back.
        while (this.blocked(this.pos.x, this.pos.y, this.pos.z)) this.pos.y += 0.5;
        this.g.audio.play('snap');
        this.g.ui.play();
      }
      return;
    }
    for (const t of this.tumbling.values()) {
      if (t.rest) continue;
      t.vel.y -= gravity * dt;
      t.pos.addScaledVector(t.vel, dt);
      t.rot.x += t.spin.x * dt; t.rot.y += t.spin.y * dt; t.rot.z += t.spin.z * dt;
      const land = t.pos.x > 0 && t.pos.z > 0 && t.pos.x < SIZE && t.pos.z < SIZE;
      const low = Math.min(t.h, 1) / 2;
      const inBrick = this.solid(Math.floor(t.pos.x), Math.floor((t.pos.y - low) * 2), Math.floor(t.pos.z));
      if (t.vel.y < 0 && land && (t.pos.y < low || inBrick)) {
        t.pos.y = inBrick ? (Math.floor((t.pos.y - low) * 2) + 1) / 2 + low : low;
        if (t.vel.y > -2.5) {
          // Settle flat on the nearest side.
          t.rest = true;
          const flat = (a: number) => Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
          t.rot.x = flat(t.rot.x); t.rot.z = flat(t.rot.z);
        }
        t.vel.multiplyScalar(0.45).y *= -1;
        t.spin.multiplyScalar(0.5);
      } else if (t.pos.y < -4) t.rest = true;
      this.g.view.pose(t.b.id, m.compose(t.pos, q.setFromEuler(t.rot), one).multiply(down.makeTranslation(0, -t.h / 2, 0)));
    }
  }

  private moveBalls(dt: number, gravity: number) {
    for (const b of [...this.balls]) {
      const p = b.mesh.position;
      b.life -= dt;
      b.vel.y -= gravity * 0.6 * dt;
      const steps = Math.ceil((b.vel.length() * dt) / 0.3) || 1;
      for (let i = 0; i < steps; i++) {
        p.addScaledVector(b.vel, dt / steps);
        if (this.world.at(Math.floor(p.x), Math.floor(p.y * 2), Math.floor(p.z))) {
          this.knock(p, b.vel);
          b.vel.multiplyScalar(-0.35).y = 5;
          b.life = Math.min(b.life, 1.2);
          break;
        }
        if (p.y < 0.34 && b.vel.y < 0 && p.x > 0 && p.z > 0 && p.x < SIZE && p.z < SIZE) { p.y = 0.34; b.vel.y *= -0.72; b.vel.x *= 0.9; b.vel.z *= 0.9; }
      }
      if (b.life < 0 || p.y < -4) { this.g.stage.scene.remove(b.mesh); this.balls.splice(this.balls.indexOf(b), 1); }
      else b.mesh.scale.setScalar(Math.min(1, b.life * 4));
    }
  }

  key(e: KeyboardEvent, down: boolean): boolean {
    const k = e.key.toLowerCase();
    if (k === ' ') { this.jumpHeld = this.drive.up = down; if (down && !e.repeat) this.jump(); return true; }
    if (down && !e.repeat && (k === 'f' || k === 'enter')) { this.throwBall(); return true; }
    if (down && !e.repeat && k === 'e') { this.hop(); return true; }
    if (down && !e.repeat && k === 'g') { this.feed(); return true; }
    if (down && k === 'r') { this.snapBack(); return true; }
    if (!'wasd'.includes(k) && !k.startsWith('arrow')) return false;
    if (down) this.keys.add(k); else this.keys.delete(k);
    return true;
  }
  release() { this.keys.clear(); this.jumpHeld = this.drive.up = false; this.stick = { x: 0, y: 0 }; }

  update(t: number, dt: number) {
    const has = (...k: string[]) => (k.some((x) => this.keys.has(x)) ? 1 : 0);
    let mx = has('d', 'arrowright') - has('a', 'arrowleft') + this.stick.x;
    let mz = has('s', 'arrowdown') - has('w', 'arrowup') + this.stick.y;
    const len = Math.hypot(mx, mz);
    if (len > 1) { mx /= len; mz /= len; }
    const rig = this.g.rig, gravity = THEMES[this.g.stage.theme].gravity;
    const s = Math.sin(rig.yaw), c = Math.cos(rig.yaw);
    const px = mx * c + mz * s, pz = -mx * s + mz * c, p = this.pos, nub = this.g.nub;
    let reach = 0.95;
    if (this.drive.on) {
      const d = this.drive;
      d.update(this.world, px, pz, dt);
      d.seatAt(p);
      this.facing = d.heading;
      nub.group.position.copy(p);
      nub.group.rotation.y = this.facing;
      nub.animate(dt, 0, false);
      // Swing round behind, so forward always means away from the player.
      if (len > 0.2) rig.yaw += Math.atan2(Math.sin(this.facing + Math.PI - rig.yaw), Math.cos(this.facing + Math.PI - rig.yaw)) * Math.min(1, dt * 1.5);
      reach = 0.8 + d.size / 2;
    } else {
      this.walk(px * SPEED, pz * SPEED, dt, gravity);
      // Turning sideways slowly brings the camera round, so a child can play with one thumb.
      if (len > 0.2) rig.yaw -= mx * dt * 0.9;
      this.drive.scan(this.world, p, dt);
    }
    const eye = this.drive.on ? this.drive.pos : p;
    this.friend.update(dt, p, this.facing, this.drive.on ? this.drive.petAt(this.ride, this.g.save.nub.hat ? 0.5 : 0) : undefined);

    for (const gem of [...this.gems]) {
      gem.o.rotation.y = t * 2.4;
      gem.o.position.y = gem.at.y + Math.sin(t * 3 + gem.at.x) * 0.12;
      if (Math.hypot(gem.at.x - eye.x, gem.at.z - eye.z) < reach && Math.abs(gem.at.y - eye.y - 0.6) < reach + 0.25) {
        this.g.stage.scene.remove(gem.o);
        this.gems.splice(this.gems.indexOf(gem), 1);
        this.found++;
        this.g.audio.play('gem', 1 + this.found * 0.06);
        this.g.bits.burst(gem.at, [COLOR3[2], COLOR3[10]], 14, 5);
        this.g.ui.play();
        if (!this.gems.length) {
          this.g.save.gems++;
          this.g.saveSoon();
          this.g.celebrate(p);
          this.g.ui.starFly('You found all the gems!');
          setTimeout(() => { if (this.g.mode === 'play') this.scatter(); }, 3500);
        }
      }
    }
    this.moveBalls(dt, gravity);
    if (this.tumbling.size) this.moveTumbling(dt, gravity);
    rig.target.copy(eye).y += 1.3;
  }

  private walk(wx: number, wz: number, dt: number, gravity: number) {
    const ease = 1 - Math.exp(-dt * (this.ground ? 14 : 6));
    this.vel.x += (wx - this.vel.x) * ease;
    this.vel.z += (wz - this.vel.z) * ease;

    this.slide('x', this.vel.x * dt);
    this.slide('z', this.vel.z * dt);

    this.vel.y = Math.max(-30, this.vel.y - gravity * dt);
    const p = this.pos, wasAir = !this.ground, fall = this.vel.y;
    let dy = this.vel.y * dt;
    this.ground = false;
    while (dy !== 0) {
      const part = Math.max(-0.4, Math.min(0.4, dy));
      dy -= part;
      const y = p.y + part;
      if (part < 0 && y <= 0 && p.y >= 0 && this.overLand()) { p.y = 0; this.ground = true; break; }
      if (this.blocked(p.x, y, p.z)) {
        if (part < 0) { p.y = (Math.floor(y * 2 + 0.001) + 1) / 2; this.ground = true; }
        this.vel.y = Math.min(0, this.vel.y);
        break;
      }
      p.y = y;
    }
    if (this.ground) {
      this.vel.y = 0;
      this.late = 0.12;
      const under = this.world.brickAt(Math.floor(p.x), Math.round(p.y * 2) - 1, Math.floor(p.z));
      const stepped = (under?.id ?? 0) !== this.step || (wasAir && fall < -2);
      this.step = under?.id ?? 0;
      if (stepped && under && PART[under.p].feel === 'music') {
        this.g.audio.tune(noteOf(under.c));
        this.g.bits.burst(p, [COLOR3[under.c], COLOR3[10]], 7, 3);
      }
      if (under && PART[under.p].feel === 'bounce') {
        this.vel.y = Math.sqrt(2 * gravity * (gravity < 15 ? 9 : 6));
        this.ground = false;
        this.late = 0;
        this.g.nub.land(1);
        this.g.audio.play('boing');
        this.g.bits.burst(p, [COLOR3[under.c], COLOR3[10]], 10, 4);
      } else {
        if (wasAir && fall < -4) { this.g.nub.land(Math.min(1, -fall / 14)); this.g.bits.burst(p, [COLOR3[10]], 4, 2, 0.5); }
        if (p.x > 1.5 && p.z > 1.5 && p.x < SIZE - 1.5 && p.z < SIZE - 1.5) this.safe.copy(p);
      }
    } else this.late -= dt;
    if (p.y < -2) {
      this.g.audio.play('splash');
      this.g.bits.burst(p.clone().setY(-1.8), [COLOR3[6], COLOR3[10]], 26, 7);
      p.copy(this.safe).y += 5;
      while (this.blocked(p.x, p.y, p.z)) p.y += 0.5;
      this.vel.set(0, 0, 0);
    }

    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (speed > 0.6) {
      let turn = Math.atan2(this.vel.x, this.vel.z) - this.facing;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.facing += turn * (1 - Math.exp(-dt * 12));
    }
    const { nub } = this.g;
    nub.group.position.copy(p);
    nub.group.rotation.y = this.facing;
    nub.animate(dt, speed, !this.ground);
  }

  /** Bring the camera closer when a wall is in the way. */
  reach = (from: THREE.Vector3, dir: THREE.Vector3, dist: number): number => {
    const hit = this.world.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, dist);
    return hit && hit.y >= 0 ? Math.max(2.2, hit.dist - 0.4) : dist;
  };
}
