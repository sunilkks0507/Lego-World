import * as THREE from 'three';
import { PART, noteOf, tipped } from '../core/parts';
import { SIZE, World, type Brick } from '../core/grid';
import { COLOR3, basePoint, matrixOf, tiltOf } from '../render/bricks';
import { THEMES } from '../render/stage';
import type { Game } from '../game';
import { Drive } from './drive';
import { Friend } from './friend';
import { Physics, type Ball, type Touch } from './physics';
import { Targets } from './targets';
import { Townsfolk } from './townsfolk';

const RADIUS = 0.36, TALL = 1.35, SPEED = 6.2;
export const GEMS = 8;

/** A piece on its way home, from wherever it lay. */
interface Homing { b: Brick; h: number; pos: THREE.Vector3; rot: THREE.Quaternion }
export type BallKind = 'ball' | 'big' | 'bouncy';
const BALLS: Record<BallKind, { r: number; bounce: number; mass: number; power: number }> = {
  ball: { r: 0.34, bounce: 0.55, mass: 6, power: 1 },
  big: { r: 0.72, bounce: 0.25, mass: 24, power: 2 },
  bouncy: { r: 0.4, bounce: 0.93, mass: 4, power: 1 },
};
const MAX_BALLS = 7, MAX_MARBLES = 14;
const LAMPS = new Set(['lamp', 'lampoff']);

const turnOf = (b: Brick) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (b.r * Math.PI) / 2);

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
  private gems: { o: THREE.Object3D; at: THREE.Vector3; fall?: number }[] = [];
  /** Physics starts as soon as its engine has loaded. Until then Nub can already walk around. */
  phys?: Physics;
  ballKind: BallKind = 'ball';
  private homing = new Map<number, Homing>();
  private lumps: THREE.Box3[] = [];
  private doors: { b: Brick; at: THREE.Vector3; open: number; reach: number }[] = [];
  /** A lamp close enough to switch. */
  lamp = 0;
  private look = 0;
  targets: Targets;
  folk: Townsfolk;
  private returning = 0;
  private ride = new THREE.Vector3();
  private gemGeo = new THREE.OctahedronGeometry(0.42);
  private gemMat = new THREE.MeshStandardMaterial({ color: '#ffcb1f', emissive: '#ff9d00', emissiveIntensity: 0.55, roughness: 0.2 });
  private ballGeo = new THREE.SphereGeometry(1, 20, 16);

  drive: Drive;
  friend: Friend;
  /** The piece Nub stood on last, so a music tile plays once for each step. */
  private step = 0;

  constructor(private g: Game) {
    this.drive = new Drive(g);
    this.friend = new Friend(g);
    this.targets = new Targets(g);
    this.folk = new Townsfolk(g);
    this.drive.onCrash = (at, push) => this.knock(at, push, 1);
  }

  private startPhysics() {
    this.stopPhysics();
    if (!Physics.ready) {
      void Physics.load().then((ok) => { if (ok && this.g.mode === 'play' && !this.phys) this.startPhysics(); });
      return;
    }
    this.phys = new Physics(THEMES[this.g.stage.theme].gravity);
    for (const b of this.world.bricks.values()) this.phys.stand(b);
    if (this.drive.on) this.phys.setCar(this.drive.v.bricks, this.drive.middle);
  }
  private stopPhysics() {
    for (const b of this.phys?.balls ?? []) this.g.stage.scene.remove(b.mesh);
    this.phys?.dispose();
    this.phys = undefined;
  }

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
    this.startPhysics();
    // Doors are shut until somebody comes near.
    this.doors = [];
    for (const b of this.world.bricks.values()) if (['door', 'garage'].includes(PART[b.p].base) && !PART[b.p].tip) {
      this.doors.push({ b, at: basePoint(b), open: 0, reach: 1.6 + PART[b.p].w / 2 });
      this.g.view.doors.set(b.id, 0);
      this.g.view.pose(b.id, matrixOf(b));
    }
    this.folk.enter(this.world, this.pos);
    this.lamp = 0;
  }

  exit() {
    this.drive.on = false;
    this.g.nub.group.rotation.set(0, 0, 0);
    this.g.nub.group.scale.setScalar(1);
    this.snapBack(true);
    this.friend.exit();
    this.folk.exit();
    this.targets.stop();
    this.g.view.doors.clear();
    for (const d of this.doors) this.g.view.pose(d.b.id, matrixOf(d.b));
    this.doors = [];
    for (const x of this.gems) this.g.stage.scene.remove(x.o);
    this.stopPhysics();
    this.gems = [];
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

  /** Flat, empty ground a few steps ahead, for things to throw balls at. */
  openSpot(far: number): { x: number; z: number; turn: number } {
    const free = (x: number, z: number) => {
      for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) {
        const cx = Math.floor(x) + i, cz = Math.floor(z) + k;
        if (cx < 1 || cz < 1 || cx >= SIZE - 1 || cz >= SIZE - 1 || this.world.at(cx, 0, cz) || this.world.at(cx, 2, cz)) return false;
      }
      return true;
    };
    for (const d of [far, far + 2, far - 1, far + 5, far + 9, far + 14]) for (let i = 0; i < 16; i++) {
      const a = this.facing + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI) / 8;
      const x = this.pos.x + Math.sin(a) * d, z = this.pos.z + Math.cos(a) * d;
      if (free(x, z)) { if (!this.drive.on) this.facing = a; return { x, z, turn: a }; }
    }
    return { x: this.pos.x + Math.sin(this.facing) * 4, z: this.pos.z + Math.cos(this.facing) * 4, turn: this.facing };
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

  /** A big fallen piece that Nub would walk into. */
  private lump(x: number, y: number, z: number): THREE.Box3 | undefined {
    return this.lumps.find((b) => x + RADIUS > b.min.x + 0.03 && x - RADIUS < b.max.x - 0.03 && z + RADIUS > b.min.z + 0.03 && z - RADIUS < b.max.z - 0.03 && y < b.max.y - 0.02 && y + TALL > b.min.y + 0.02);
  }
  private blocked(x: number, y: number, z: number): boolean { return this.walled(x, y, z) || !!this.lump(x, y, z); }
  private walled(x: number, y: number, z: number): boolean {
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
      const parked = d.park(this.world);
      this.phys?.dropCar();
      if (parked) for (const b of d.v.bricks) { const now = this.world.bricks.get(b.id); if (now) this.phys?.stand(now); }
      else this.snapBack(true);
      this.pos.copy(this.spawn(d.pos));
      this.vel.set(0, 0, 0);
      this.g.nub.group.scale.setScalar(1);
      this.g.rig.dist = 10.5;
      this.g.audio.play('jump');
    } else if (d.near && !this.homing.size) {
      d.start(this.world);
      for (const b of d.v.bricks) this.phys?.unstand(b.id);
      this.phys?.setCar(d.v.bricks, d.middle);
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
    if (this.drive.on || !this.phys) return;
    const mine = this.phys.balls.filter((b) => b.kind === 'ball');
    if (mine.length >= MAX_BALLS) this.dropBall(mine[0]);
    const kind = BALLS[this.ballKind], c = [0, 2, 6, 9][Math.floor(Math.random() * 4)];
    const dir = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
    const mesh = this.ballMesh(kind.r, this.ballKind === 'bouncy' ? 3 : c);
    mesh.position.copy(this.pos).addScaledVector(dir, 0.3).y += Math.max(1.1, kind.r + 0.1);
    this.phys.addBall(mesh, dir.multiplyScalar(this.ballKind === 'big' ? 15 : 17).setY(Math.min(2.4, THEMES[this.g.stage.theme].gravity * 0.1)), { ...kind, life: this.ballKind === 'bouncy' ? 9 : 6 });
    this.g.nub.land(0.5);
    this.g.audio.play('throw');
  }
  private ballMesh(r: number, c: number): THREE.Mesh {
    const mesh = new THREE.Mesh(this.ballGeo, new THREE.MeshStandardMaterial({ color: COLOR3[c], roughness: 0.3 }));
    mesh.castShadow = true;
    mesh.scale.setScalar(r);
    this.g.stage.scene.add(mesh);
    return mesh;
  }
  private dropBall(b: Ball) {
    this.g.stage.scene.remove(b.mesh);
    (b.mesh.material as THREE.Material).dispose();
    this.phys?.dropBall(b);
  }

  /** True when there is a marble starter to let marbles out of. */
  get hasMarbles() { return [...this.world.bricks.values()].some((b) => b.p === 'mstart'); }
  /** Let one marble out of every starter. */
  marbles() {
    if (!this.phys) return;
    let c = Math.floor(Math.random() * 10);
    for (const b of this.world.bricks.values()) {
      if (b.p !== 'mstart') continue;
      const all = this.phys.balls.filter((q) => q.kind === 'marble');
      if (all.length >= MAX_MARBLES) this.dropBall(all[0]);
      const mesh = this.ballMesh(0.34, c++ % 10), a = (b.r * Math.PI) / 2;
      mesh.position.copy(basePoint(b)).y += 1.8;
      this.phys.addBall(mesh, new THREE.Vector3(Math.cos(a) * 3, 0, -Math.sin(a) * 3), { r: 0.34, bounce: 0.1, mass: 1.2, power: 0, life: 45, kind: 'marble' });
    }
    this.g.audio.play('pop');
  }

  /** A ball or marble has just bumped into a snapped piece. */
  private touched({ ball, id, at, speed }: Touch) {
    const b = this.world.bricks.get(id);
    if (!b) return;
    const part = PART[b.p], v = ball.vel;
    if (part.feel === 'music') { this.g.audio.tune(noteOf(b.c)); this.g.bits.burst(at, [COLOR3[b.c], COLOR3[10]], 5, 3); return; }
    if (part.feel === 'bounce' && v.y < 0) {
      ball.body.setLinvel({ x: v.x, y: 15, z: v.z }, true);
      this.g.audio.play('boing');
      return;
    }
    if (ball.kind === 'marble') {
      if (b.p !== 'mbell' || ball.life <= 0.5) return;
      ball.life = Math.min(ball.life, 0.5);
      this.g.audio.play('star');
      this.g.bits.burst(at, COLOR3, 26, 6);
      return;
    }
    // Landing softly on a roof breaks nothing. Flying into a wall does.
    if (speed < 7 || Math.abs(v.y) > Math.hypot(v.x, v.z) * 2) return;
    this.knock(at, v, ball.power);
    ball.body.setLinvel(ball.power > 1 ? { x: v.x * 0.55, y: v.y * 0.5, z: v.z * 0.55 } : { x: v.x * -0.3, y: 4, z: v.z * -0.3 }, true);
    ball.life = Math.min(ball.life, 5);
  }

  /** Knock out the pieces around a point, then let anything left hanging fall too. */
  private knock(at: THREE.Vector3, push: THREE.Vector3, power: number) {
    if (this.homing.size || !this.phys || !power) return;
    const before = this.world.floating();
    const hit = new Set<number>();
    for (let x = -power; x <= power; x++) for (let z = -power; z <= power; z++) for (let y = -2 * power; y <= 2 * power; y++) {
      const id = this.world.at(Math.floor(at.x) + x, Math.floor(at.y * 2) + y, Math.floor(at.z) + z);
      if (id) hit.add(id);
    }
    if (!hit.size) return;
    const loose = (id: number, k: number) => {
      const b = this.world.remove(id);
      if (!b) return;
      const away = basePoint(b).sub(at).setY(0).normalize();
      this.phys!.loosen(b, new THREE.Vector3(push.x * 0.28 * k + away.x * 3 * k, (3 + Math.random() * 5) * k, push.z * 0.28 * k + away.z * 3 * k),
        new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(9 * k));
    };
    for (const id of hit) loose(id, 1);
    // What has lost its support drops straight down.
    for (const id of this.world.floating()) if (!before.has(id)) loose(id, 0);
    this.phys.wake();
    this.g.audio.play('crash');
    this.g.ui.play();
    this.g.learn('fix');
  }
  get broken() { return !!this.phys?.rubble.size && !this.homing.size; }

  /** Everything flies home, because in Snapton nothing stays broken. Builds that were driven away come back too. */
  snapBack(now = false) {
    if (now) { this.home(); return; }
    if (this.homing.size || (!this.phys?.rubble.size && !this.drive.moved.size)) return;
    if (this.drive.on) this.hop();
    for (const t of this.phys?.rubble.values() ?? []) this.homing.set(t.b.id, { b: this.g.world.bricks.get(t.b.id) ?? t.b, h: t.h, pos: t.pos.clone(), rot: t.rot.clone() });
    // Parked builds join in from wherever they stand.
    for (const id of this.drive.moved) {
      const b = this.world.bricks.get(id), to = this.g.world.bricks.get(id);
      if (!b || !to || this.homing.has(id)) continue;
      const h = PART[b.p].h / 2, pos = basePoint(b);
      pos.y += h / 2;
      this.homing.set(id, { b: to, h, pos, rot: turnOf(b) });
    }
    this.phys?.settleAll();
    this.returning = 0;
    this.g.audio.play('whoosh');
    this.g.ui.play();
  }
  /** Put every piece back where it was built. */
  private home() {
    const ids = new Set([...this.homing.keys(), ...(this.phys?.rubble.keys() ?? []), ...this.drive.moved]);
    this.homing.clear();
    this.phys?.forget();
    this.phys?.dropCar();
    this.drive.moved.clear();
    if (!ids.size) return;
    this.world = this.g.world.clone();
    for (const id of ids) {
      const b = this.world.bricks.get(id);
      if (!b) continue;
      this.g.view.pose(id, matrixOf(b));
      this.phys?.unstand(id);
      this.phys?.stand(b);
    }
    for (const d of this.doors) d.b = this.world.bricks.get(d.b.id) ?? d.b;
  }

  private flyHome(dt: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), down = new THREE.Matrix4(), p = new THREE.Vector3();
    this.returning += dt / 0.7;
    const k = Math.min(1, this.returning) ** 2;
    for (const t of this.homing.values()) {
      basePoint(t.b, p).y += t.h / 2;
      p.lerpVectors(t.pos, p, k).y += Math.sin(k * Math.PI) * 2;
      q.slerpQuaternions(t.rot, turnOf(t.b), k);
      this.g.view.pose(t.b.id, m.compose(p, q, one).multiply(down.makeTranslation(0, -t.h / 2, 0)).multiply(tiltOf(t.b.p)));
    }
    if (this.returning < 1) return;
    this.home();
    // Nub may be standing where a wall just came back.
    this.lumps = [];
    if (!this.drive.on) while (this.blocked(this.pos.x, this.pos.y, this.pos.z)) this.pos.y += 0.5;
    this.g.audio.play('snap');
    this.g.ui.play();
  }

  private movePhysics(dt: number) {
    const { phys } = this;
    if (!phys) return;
    if (this.drive.on) { phys.moveNub(null); phys.moveCar(this.drive.pos, this.drive.turnOf()); } else phys.moveNub(this.pos);
    const k = phys.update(dt, (t) => this.touched(t));
    if (!this.homing.size) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), down = new THREE.Matrix4();
      for (const t of phys.rubble.values()) {
        const still = t.sunk || t.body.isSleeping();
        if (still && t.drawn) continue;
        t.drawn = still;
        if (still) { p.copy(t.pos); q.copy(t.rot); } else { p.lerpVectors(t.was, t.pos, k); q.slerpQuaternions(t.turned, t.rot, k); }
        this.g.view.pose(t.b.id, m.compose(p, q, one).multiply(down.makeTranslation(0, -t.h / 2, 0)).multiply(tiltOf(t.b.p)));
      }
    }
    for (const b of [...phys.balls]) {
      b.life -= dt;
      if (b.life < 0 || b.pos.y < -4) {
        if (b.pos.y < -4) this.g.bits.burst(b.pos.clone().setY(-1.8), [COLOR3[6], COLOR3[10]], 6, 3);
        this.dropBall(b);
      } else b.mesh.scale.setScalar(b.r * Math.min(1, b.life * 4));
    }
    this.targets.update(phys);
  }

  /** Doors swing open for Nub, for cars and even for balls, and close again behind them. */
  private moveDoors(dt: number) {
    if (!this.doors.length) return;
    const who = [this.drive.on ? this.drive.pos : this.pos, ...(this.phys?.balls.map((b) => b.pos) ?? []), ...this.folk.places()];
    for (const d of this.doors) {
      if (this.phys?.rubble.has(d.b.id) || this.homing.has(d.b.id) || !this.world.bricks.has(d.b.id)) continue;
      const near = who.some((p) => Math.hypot(p.x - d.at.x, p.z - d.at.z) < d.reach + 0.8 && Math.abs(p.y - d.at.y) < PART[d.b.p].h / 2 + 0.6);
      const to = near ? 1 : 0;
      if (d.open === to) continue;
      if (near && d.open === 0) this.g.audio.play('door');
      d.open = near ? Math.min(1, d.open + dt * 4.5) : Math.max(0, d.open - dt * 2);
      this.g.view.doors.set(d.b.id, d.open);
      this.g.view.pose(d.b.id, matrixOf(this.world.bricks.get(d.b.id)!));
    }
  }

  /** Switch a lamp on or off. It stays that way. */
  toggleLamp(id: number) {
    const here = this.world.bricks.get(id), kept = this.g.world.bricks.get(id);
    if (!here || !kept || !LAMPS.has(PART[here.p].base) || this.homing.size) return;
    here.p = kept.p = tipped(PART[here.p].base === 'lamp' ? 'lampoff' : 'lamp', PART[here.p].tip);
    this.g.view.remove(id);
    this.g.view.add(here);
    this.g.stage.setLamps([...this.world.bricks.values()].filter((b) => PART[b.p].base === 'lamp').map((b) => basePoint(b)));
    this.g.audio.play('turn');
    this.g.saveSoon();
  }
  private findLamp(dt: number) {
    if ((this.look -= dt) > 0) return;
    this.look = 0.2;
    let best = 0, dist = 2.6;
    if (!this.drive.on) for (const b of this.world.bricks.values()) {
      if (!LAMPS.has(PART[b.p].base)) continue;
      const d = Math.hypot(b.x + 0.5 - this.pos.x, b.y / 2 - this.pos.y, b.z + 0.5 - this.pos.z);
      if (d < dist) { dist = d; best = b.id; }
    }
    if (!!best !== !!this.lamp) { this.lamp = best; this.g.ui.play(); }
    this.lamp = best;
  }
  /** Tapping the world: lamps switch, and marble starters let a marble out. */
  tap(x: number, y: number) {
    const { origin: o, direction: d } = this.g.rayAt(x, y).ray, hit = this.world.cast(o.x, o.y, o.z, d.x, d.y, d.z);
    const b = hit && this.world.brickAt(hit.x, hit.y, hit.z);
    if (!b) return;
    if (LAMPS.has(PART[b.p].base)) this.toggleLamp(b.id);
    else if (b.p === 'mstart') this.marbles();
  }

  /** Gems drop when the wall below them goes, and never end up where Nub cannot get to. */
  private dropGems(dt: number) {
    for (const gem of this.gems) {
      const x = Math.floor(gem.at.x), z = Math.floor(gem.at.z);
      const under = (y: number) => y <= 0.76 || this.solid(x, Math.round((y - 0.75) * 2) - 1, z);
      if (gem.fall === undefined && under(gem.at.y)) continue;
      gem.fall = (gem.fall ?? 0) + 14 * dt;
      let floor = Math.round((gem.at.y - 0.75) * 2);
      while (floor > 0 && !this.solid(x, floor - 1, z)) floor--;
      gem.at.y -= gem.fall * dt;
      if (gem.at.y > floor / 2 + 0.75) continue;
      gem.at.y = floor / 2 + 0.75;
      gem.fall = undefined;
      const spots = this.reachable();
      if (spots.some((s) => s[0] === x && s[2] === z && Math.abs(s[1] - floor) < 3)) continue;
      const [near] = spots.sort((a, b) => Math.hypot(a[0] - x, a[2] - z) - Math.hypot(b[0] - x, b[2] - z));
      if (near) gem.at.set(near[0] + 0.5, near[1] / 2 + 0.75, near[2] + 0.5);
      gem.o.position.copy(gem.at);
    }
  }

  key(e: KeyboardEvent, down: boolean): boolean {
    const k = e.key.toLowerCase();
    if (k === ' ') { this.jumpHeld = this.drive.up = down; if (down && !e.repeat) this.jump(); return true; }
    if (down && !e.repeat && (k === 'f' || k === 'enter')) { this.throwBall(); return true; }
    if (down && !e.repeat && k === 'e') { this.hop(); return true; }
    if (down && !e.repeat && k === 'g') { this.feed(); return true; }
    if (down && !e.repeat && k === 'l') { if (this.lamp) this.toggleLamp(this.lamp); return true; }
    if (down && !e.repeat && k === 'm') { this.marbles(); return true; }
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
    this.lumps = this.drive.on ? [] : (this.phys?.obstacles(p) ?? []);
    // A piece that landed on Nub must not hold Nub down.
    const on = this.lump(p.x, p.y, p.z);
    if (on) this.lumps = this.lumps.filter((b) => b !== on && !b.intersectsBox(on));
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
    this.movePhysics(dt);
    if (this.homing.size) this.flyHome(dt);
    this.dropGems(dt);
    this.moveDoors(dt);
    this.findLamp(dt);
    this.folk.update(dt, this.world, p);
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
        if (part < 0) { p.y = this.walled(p.x, y, p.z) ? (Math.floor(y * 2 + 0.001) + 1) / 2 : this.lump(p.x, y, p.z)!.max.y; this.ground = true; }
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
