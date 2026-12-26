import * as THREE from 'three';
import { PART } from '../core/parts';
import { SIZE, eachCell, groupPiece, type World } from '../core/grid';
import { drives, vehicleFrom, type Vehicle } from '../core/vehicle';
import { COLOR3, basePoint, matrixOf } from '../render/bricks';
import type { Game } from '../game';

/** Faster than this, a vehicle knocks pieces loose. Slower, it just stops. */
const CRASH = 6.5;
const REACH = 2.2, SEA = -2.1, FAR = 85, CEILING = 26;
const FRONT = [Math.PI / 2, Math.PI, -Math.PI / 2, 0];
/** Which axis a piece spins around, and how high its middle is. */
const SPINS: Record<string, { axis: 'x' | 'y' | 'z'; at: number }> = {
  wheel3: { axis: 'z', at: 1.5 }, bikewheel: { axis: 'z', at: 1.5 }, prop: { axis: 'x', at: 1.5 }, rotor: { axis: 'y', at: 0 },
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Lets Nub hop into a build and drive, sail or fly it. The build itself is never changed. */
export class Drive {
  on = false;
  /** A build close enough to hop into. */
  near: Vehicle | null = null;
  v!: Vehicle;
  pos = new THREE.Vector3();
  up = false;
  /** Pieces that have been parked somewhere new. */
  moved = new Set<number>();
  private yaw = 0;
  private speed = 0;
  private fall = 0;
  private roll = 0;
  private tilt = 0;
  private cells: [number, number, number][] = [];
  private seat = new THREE.Vector3();
  private roof = 0;
  middle = new THREE.Vector3();
  private safe = { x: 0, z: 0, yaw: 0 };
  private wait = 0;

  constructor(private g: Game) {}

  /** Look for something to drive, a few times a second. */
  scan(world: World, at: THREE.Vector3, dt: number) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.25;
    let best: Vehicle | null = null, dist = REACH;
    const seen = new Set<number>();
    for (const b of world.bricks.values()) {
      if (!drives(b) || seen.has(b.id)) continue;
      basePoint(b, this.middle);
      if (Math.hypot(this.middle.x - at.x, this.middle.z - at.z) > 16) continue;
      const v = vehicleFrom(world, b);
      if (!v) continue;
      for (const q of v.bricks) seen.add(q.id);
      // How far away its nearest edge is, not its wheels or mast.
      const dx = Math.max(v.x - at.x, 0, at.x - v.x - v.w), dz = Math.max(v.z - at.z, 0, at.z - v.z - v.d);
      const dy = Math.max(v.y / 2 - at.y - 1.5, 0, at.y - (v.y + v.h) / 2);
      const d = Math.hypot(dx, dy, dz);
      if (d < dist) { dist = d; best = v; }
    }
    const was = !!this.near;
    this.near = best;
    if (was !== !!this.near) this.g.ui.play();
    if (this.near) this.g.learn('drive');
  }

  get heading() { return FRONT[this.v.front] + this.yaw; }

  start(world: World) {
    const v = (this.v = this.near!);
    this.near = null;
    this.on = true;
    this.middle.set(v.x + v.w / 2, v.y / 2, v.z + v.d / 2);
    this.pos.copy(this.middle);
    this.yaw = this.speed = this.fall = this.roll = this.tilt = 0;
    this.up = false;
    this.safe = { x: this.pos.x, z: this.pos.z, yaw: 0 };
    this.cells = [];
    const tops = new Map<string, number>();
    for (const b of v.bricks) {
      const soft = PART[b.p].feel === 'pass';
      eachCell(b, (x, y, z) => {
        if (!soft) this.cells.push([x + 0.5 - this.middle.x, (y - v.y) / 2, z + 0.5 - this.middle.z]);
        tops.set(`${x},${z}`, Math.max(tops.get(`${x},${z}`) ?? 0, y + 1));
      });
      world.remove(b.id);
      this.moved.add(b.id);
    }
    // Very big builds are checked against walls at a sample of points.
    const every = Math.ceil(this.cells.length / 700);
    if (every > 1) this.cells = this.cells.filter((_, i) => i % every === 0);
    this.sit(tops);
    this.g.audio.play('whoosh');
  }

  /** Sit on a seat, stand behind the steering wheel, or ride on top. */
  private sit(tops: Map<string, number>) {
    const v = this.v, find = (...ids: string[]) => v.bricks.find((b) => ids.includes(b.p));
    const f = FRONT[v.front], fx = Math.round(Math.sin(f)), fz = Math.round(Math.cos(f));
    const seat = find('seat'), steer = find('steer', 'saddle');
    if (seat) basePoint(seat, this.seat).add(new THREE.Vector3(fx * 0.25, 0.92, fz * 0.25));
    else {
      const back = steer?.p === 'steer' ? 1 : 0;
      const x = steer ? steer.x - fx * back : Math.floor(this.middle.x), z = steer ? steer.z - fz * back : Math.floor(this.middle.z);
      const top = tops.get(`${x},${z}`) ?? (steer ? steer.y : v.y + v.h);
      this.seat.set(x + 0.5, top / 2, z + 0.5);
    }
    // The animal rides on Nub's head, or on the roof when there is one.
    this.roof = Math.max(this.seat.y + 1.06, (tops.get(`${Math.floor(this.seat.x)},${Math.floor(this.seat.z)}`) ?? 0) / 2) - this.middle.y;
    this.seat.sub(this.middle);
  }

  /** Told when a fast vehicle runs into something. */
  onCrash?: (at: THREE.Vector3, push: THREE.Vector3) => void;
  private hit = new THREE.Vector3();

  private blocked(world: World, x: number, y: number, z: number, yaw: number): boolean {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [cx, cy, cz] of this.cells) {
      const id = world.at(Math.floor(x + cx * c + cz * s), Math.floor((y + cy) * 2 + 0.01), Math.floor(z - cx * s + cz * c));
      if (id && PART[world.bricks.get(id)!.p].feel !== 'pass') { this.hit.set(x + cx * c + cz * s, y + cy + 0.1, z - cx * s + cz * c); return true; }
    }
    return false;
  }
  private overLand() { return this.pos.x > 0 && this.pos.z > 0 && this.pos.x < SIZE && this.pos.z < SIZE; }

  /** `wx` and `wz` say where the player is pushing, in world directions, up to a length of 1. */
  update(world: World, wx: number, wz: number, dt: number) {
    const p = this.pos, { kind } = this.v, push = Math.hypot(wx, wz);
    const top = kind === 'plane' ? 13 : 10;
    let want = 0;
    if (push > 0.12) {
      const turn = wrap(Math.atan2(wx, wz) - this.heading);
      // Pulling straight back reverses, so nobody gets stuck against a wall.
      const back = Math.abs(turn) > 2.5 && this.speed < 2;
      want = back ? -4 * push : top * push * Math.max(0.25, Math.cos(turn));
      const step = (back ? 0 : Math.max(-1, Math.min(1, turn * 2))) * 2.6 * dt;
      const free = !this.blocked(world, p.x, p.y, p.z, this.yaw + step) || this.blocked(world, p.x, p.y, p.z, this.yaw);
      if (free) this.yaw += step;
      this.tilt += ((kind === 'car' ? 0 : -step * 9) - this.tilt) * Math.min(1, dt * 5);
    } else this.tilt *= Math.exp(-dt * 5);
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * 3));

    const stuck = this.blocked(world, p.x, p.y, p.z, this.yaw);
    const go = (axis: 'x' | 'z', by: number) => {
      const was = p[axis];
      p[axis] += by;
      if (stuck || !this.blocked(world, p.x, p.y, p.z, this.yaw)) return;
      const at = this.hit.clone();
      if (!this.blocked(world, p.x, p.y + 0.5, p.z, this.yaw)) { p.y += 0.5; return; }
      if (Math.abs(this.speed) > CRASH) {
        this.onCrash?.(at, new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(this.speed * 1.4));
        this.speed *= 0.72;
      }
      p[axis] = was;
      this.speed *= 0.9;
    };
    go('x', Math.sin(this.heading) * this.speed * dt);
    go('z', Math.cos(this.heading) * this.speed * dt);
    // The sea goes on for a long way, but not for ever.
    const mid = SIZE / 2, out = Math.hypot(p.x - mid, p.z - mid);
    if (out > FAR) { p.x = mid + ((p.x - mid) * FAR) / out; p.z = mid + ((p.z - mid) * FAR) / out; }

    if (kind === 'plane') {
      const lift = this.up ? 7 : -3.2;
      this.fall += (lift - this.fall) * (1 - Math.exp(-dt * 3));
      if (p.y > CEILING) this.fall = Math.min(0, this.fall);
    } else this.fall = Math.max(-20, this.fall - 24 * dt);
    const floor = this.overLand() ? 0 : kind === 'car' ? -9 : SEA;
    const y = p.y + this.fall * dt;
    if (y <= floor && p.y >= floor - 0.01) { p.y = floor; this.fall = 0; }
    else if (y < floor) p.y = Math.min(floor, p.y + dt * 7); // A boat climbing back onto the beach.
    else if (!stuck && this.blocked(world, p.x, y, p.z, this.yaw)) {
      if (this.fall < 0) p.y = Math.min(p.y, (Math.floor(y * 2 + 0.01) + 1) / 2);
      this.fall = 0;
    } else p.y = y;

    if (this.overLand() && p.x > 3 && p.z > 3 && p.x < SIZE - 3 && p.z < SIZE - 3) this.safe = { x: p.x, z: p.z, yaw: this.yaw };
    if (p.y < -4) {
      this.g.audio.play('splash');
      this.g.bits.burst(p.clone().setY(-1.8), [COLOR3[6], COLOR3[10]], 30, 8);
      p.set(this.safe.x, 4, this.safe.z);
      this.yaw = this.safe.yaw;
      this.speed = this.fall = 0;
    }
    this.roll += this.speed * dt;
    this.draw();
  }

  private draw() {
    const car = new THREE.Matrix4().compose(this.pos, this.turnOf(), new THREE.Vector3(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-this.middle.x, -this.middle.y, -this.middle.z));
    const m = new THREE.Matrix4(), t = new THREE.Matrix4();
    for (const b of this.v.bricks) {
      m.copy(car).multiply(matrixOf(b, t));
      const s = SPINS[b.p];
      if (s) {
        const a = s.axis === 'z' ? -this.roll / 1.45 : this.roll * 0.6 + performance.now() * 0.02;
        m.multiply(t.makeTranslation(0, s.at, 0));
        m.multiply(s.axis === 'x' ? t.makeRotationX(a) : s.axis === 'y' ? t.makeRotationY(a) : t.makeRotationZ(a));
        m.multiply(t.makeTranslation(0, -s.at, 0));
      }
      this.g.view.pose(b.id, m);
    }
  }
  turnOf() {
    // Lean into corners around the way it is facing.
    const lean = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)), this.tilt);
    return lean.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw));
  }
  /** Where Nub sits, in the world. */
  seatAt(out: THREE.Vector3) { return out.copy(this.seat).applyQuaternion(this.turnOf()).add(this.pos); }
  petAt(out: THREE.Vector3, hat: number) { return out.copy(this.seat).setY(this.roof + hat).applyQuaternion(this.turnOf()).add(this.pos); }
  get size() { return Math.max(this.v.w, this.v.d); }

  /** Hop out: line the build up with the studs and park it in the nearest free place. */
  park(world: World): boolean {
    this.on = false;
    this.g.view.dirty = true;
    const piece = groupPiece(this.v.bricks, ((Math.round(this.yaw / (Math.PI / 2)) % 4) + 4) % 4);
    const lim = (v: number, size: number) => Math.min(SIZE - size, Math.max(0, Math.round(v - size / 2)));
    const cx = lim(this.pos.x, piece.w), cz = lim(this.pos.z, piece.d);
    for (let r = 0; r < SIZE; r++)
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z += Math.abs(x - cx) === r || r === 0 ? 1 : 2 * r) {
        for (let y = 0; y <= 6; y++) {
          const at = piece.items.map((b, i) => ({ ...b, id: this.v.bricks[i].id, x: b.x + x, y: b.y + y, z: b.z + z }));
          if (!at.every((b) => world.fits(b))) continue;
          for (const b of at) { world.add(b); this.g.view.pose(b.id, matrixOf(b)); }
          this.wait = 0;
          return true;
        }
      }
    return false;
  }
}
