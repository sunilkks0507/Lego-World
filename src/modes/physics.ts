import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { PART, flat, type Part } from '../core/parts';
import { SIZE, type Brick, type Loose } from '../core/grid';
import { basePoint, tiltOf } from '../render/bricks';

type R = typeof RAPIER;
const STEP = 1 / 60;
/** Who bumps into whom: [is a, meets b]. */
const G = { world: 1, loose: 2, ball: 4, nub: 8, car: 16 };
const groups = (is: number, meets: number) => ((is << 16) | meets) >>> 0;

export type Box = [cx: number, cy: number, cz: number, hx: number, hy: number, hz: number];
/** The solid parts of a piece as boxes, around the middle of its underside. Doorways stay open. */
export function boxesOf(part: Part): Box[] {
  const { w, d, h, base } = part, H = h / 2;
  const at = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
  const X = w / 2, Z = d / 2;
  switch (base) {
    case 'door': case 'garage': return [at(-X, -X + 0.24, 0, H, -Z, Z), at(X - 0.24, X, 0, H, -Z, Z), at(-X, X, H - 0.26, H, -Z, Z)];
    case 'arch': return [at(-X, -X + 1, 0, H, -Z, Z), at(X - 1, X, 0, H, -Z, Z), at(-X, X, H - 0.48, H, -Z, Z)];
    case 'mtrack': return [at(-X, X, 0, 0.4, -Z, Z), at(-X, X, 0.4, 1, -Z, -0.65), at(-X, X, 0.4, 1, 0.65, Z)];
    case 'mstart': return [at(-X, X, 0, 1.4, -Z, Z), at(-X, X, 1.4, 2.6, -Z, -0.65), at(-X, X, 1.4, 2.6, 0.65, Z), at(-X, -0.65, 1.4, 2.6, -Z, Z), at(-X, X, 2.42, 2.6, -Z, Z)];
    case 'mbell': return [at(-X, X, 0, 0.4, -Z, Z), at(0.75, X, 0.4, 1, -Z, Z), at(0.12, 0.48, 0.4, H, -Z, -0.72), at(0.12, 0.48, 0.4, H, 0.72, Z)];
    case 'table': return [at(-X, X, H - 0.2, H, -Z, Z), ...[-1, 1].flatMap((x) => [-1, 1].map((z): Box => [x * 1.76, 0.4, z * 0.76, 0.12, 0.4, 0.12]))];
    case 'rotor': return [[0, H / 2, 0, 0.4, H / 2, 0.4]];
  }
  if (!part.mask) return [at(-X, X, 0, H, -Z, Z)];
  // Join the filled cells into as few boxes as is easy: runs along z, then along x.
  const out: Box[] = [];
  for (let y = 0; y < h; y++) {
    let open: { x0: number; x1: number; z0: number; z1: number }[] = [];
    for (let x = 0; x < w; x++) {
      const runs: [number, number][] = [];
      for (let z = 0; z < d; z++) if (part.mask(x, y, z)) {
        const last = runs[runs.length - 1];
        if (last && last[1] === z) last[1] = z + 1; else runs.push([z, z + 1]);
      }
      const next: typeof open = [];
      for (const [z0, z1] of runs) {
        const o = open.find((q) => q.z0 === z0 && q.z1 === z1 && q.x1 === x);
        if (o) { o.x1++; next.push(o); } else next.push({ x0: x, x1: x + 1, z0, z1 });
      }
      for (const o of open) if (!next.includes(o)) out.push(at(o.x0 - X, o.x1 - X, y / 2, (y + 1) / 2, o.z0 - Z, o.z1 - Z));
      open = next;
    }
    for (const o of open) out.push(at(o.x0 - X, o.x1 - X, y / 2, (y + 1) / 2, o.z0 - Z, o.z1 - Z));
  }
  return out;
}

const TUBES = new Set(['round', 'drum', 'pillar', 'dish']);
/** Corner points for pieces with a sloping side, so balls roll down roofs and fallen roofs lie on their side. */
function hullOf(part: Part): number[] | null {
  const { w, d, h, base } = part, H = h / 2, X = w / 2 - 0.01, Z = d / 2 - 0.01;
  const across = (pts: [z: number, y: number][]) => pts.flatMap(([z, y]) => [-X, y, z, X, y, z]);
  // Twelve flat sides instead of a true circle, so a fallen pillar rolls a little and then lies still.
  if (TUBES.has(base)) return Array.from({ length: 12 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 6, r = w / 2; return [Math.cos(a) * r, 0, Math.sin(a) * r, Math.cos(a) * r, H - 0.01, Math.sin(a) * r]; }).flat();
  switch (base) {
    case 'slope1': case 'slope2': case 'slope4': case 'gentle': case 'steep': return across([[-Z, 0], [Z, 0], [Z, 0.16], [-Z, H], [-Z + 0.16, H]]);
    case 'curve2': case 'curve4': return across([[-Z, 0], [Z, 0], [Z, 0.14], [Z * 0.7, H * 0.55], [0, H * 0.87], [-Z, H]]);
    case 'ridge': return across([[-Z, 0], [Z, 0], [Z, 0.16], [-Z, 0.16], [0.08, H], [-0.08, H]]);
    case 'pyramid': return [[-X, -Z], [X, -Z], [-X, Z], [X, Z]].flatMap(([x, z]) => [x, 0, z, x, 0.14, z]).concat([0, H, 0]);
    case 'cone1': case 'cone2': return [...Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * X, 0, Math.sin(i * 0.628) * X]).flat(), 0, H, 0];
    case 'dome': return [0, 0.5, 0.85].flatMap((k) => Array.from({ length: 10 }, (_, i) => [Math.cos(i * 0.628) * X * Math.sqrt(1 - k * k), H * k, Math.sin(i * 0.628) * X * Math.sqrt(1 - k * k)]).flat()).concat([0, H, 0]);
  }
  return null;
}
/** How heavy a piece is. Big ones are hard to push. */
const massOf = (p: Part) => Math.min(24, 0.4 + p.w * p.d * p.h * 0.16);

/** A piece that has come off and moves by itself. */
export interface Rubble { b: Brick; h: number; body: RAPIER.RigidBody; pos: THREE.Vector3; rot: THREE.Quaternion; was: THREE.Vector3; turned: THREE.Quaternion; heavy: boolean; sunk: boolean; drawn: boolean }
export interface Ball {
  mesh: THREE.Mesh; body: RAPIER.RigidBody; r: number; kind: 'ball' | 'marble'; power: number; life: number; age: number;
  /** Speed just before the last step, because a hit has already slowed it down. */
  vel: THREE.Vector3; was: THREE.Vector3; pos: THREE.Vector3; free: boolean;
}
export interface Can { mesh: THREE.Object3D; body: RAPIER.RigidBody; from: THREE.Vector3; h: number; down: boolean }
export interface Touch { ball: Ball; id: number; at: THREE.Vector3; speed: number }

const HOLD = new THREE.Vector3();

/** Everything that falls, rolls and bumps while exploring. Pieces that are still snapped together never move. */
export class Physics {
  private static lib?: R;
  private static wait?: Promise<boolean>;
  /** Fetch the physics engine. It is big, so it comes after the first screen. A failed try can be made again. */
  static load(): Promise<boolean> {
    return (Physics.wait ??= import('@dimforge/rapier3d-compat').then(async (m) => {
      const lib = (m.default ?? m) as R;
      await lib.init();
      Physics.lib = lib;
      return true;
    }).catch(() => { Physics.wait = undefined; return false; }));
  }
  static get ready() { return !!Physics.lib; }

  rubble = new Map<number, Rubble>();
  balls: Ball[] = [];
  cans: Can[] = [];
  private w: RAPIER.World;
  private R: R;
  private events: RAPIER.EventQueue;
  private fixed = new Map<number, RAPIER.RigidBody>();
  /** Which brick or ball a collider belongs to. */
  private owner = new Map<number, number | Ball>();
  private nub: RAPIER.RigidBody;
  private car?: RAPIER.RigidBody;
  private spare = 0;

  constructor(gravity: number) {
    const R = (this.R = Physics.lib!);
    this.w = new R.World({ x: 0, y: -gravity, z: 0 });
    this.w.timestep = STEP;
    this.events = new R.EventQueue(true);
    const ground = this.w.createRigidBody(R.RigidBodyDesc.fixed());
    this.w.createCollider(R.ColliderDesc.cuboid(SIZE / 2, 2, SIZE / 2).setTranslation(SIZE / 2, -2, SIZE / 2).setFriction(0.8).setRestitution(0.35).setCollisionGroups(groups(G.world, 0xffff)), ground);
    this.nub = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -50, 0));
    this.w.createCollider(R.ColliderDesc.capsule(0.32, 0.36).setTranslation(0, 0.69, 0).setFriction(0.3).setRestitution(0.5).setCollisionGroups(groups(G.nub, G.loose | G.ball)), this.nub);
  }
  dispose() { this.w.free(); this.events.free(); }

  /** The solid shapes of a piece, around the middle of the underside of its space. */
  private shapes(b: Loose): RAPIER.ColliderDesc[] {
    const part = PART[b.p], C = this.R.ColliderDesc;
    if (!part.tip) return this.upright(part);
    // A door that lies down is a floor.
    if (['door', 'garage'].includes(part.base)) return [C.cuboid(part.w / 2, part.h / 4, part.d / 2).setTranslation(0, part.h / 4, 0)];
    const m = tiltOf(b.p), lean = new THREE.Quaternion().setFromRotationMatrix(m), at = new THREE.Vector3(), q = new THREE.Quaternion();
    return this.upright(PART[flat(b.p)]).map((s) => {
      const { translation: t, rotation: r } = s;
      at.set(t.x, t.y, t.z).applyMatrix4(m);
      q.set(r.x, r.y, r.z, r.w).premultiply(lean);
      return s.setTranslation(at.x, at.y, at.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    });
  }
  private upright(part: Part): RAPIER.ColliderDesc[] {
    const C = this.R.ColliderDesc;
    if (part.feel === 'pass' && !['door', 'garage'].includes(part.base)) return [];
    const hull = hullOf(part);
    if (hull) { const d = C.convexHull(new Float32Array(hull)); if (d) return [d]; }
    if (part.base === 'mslide') {
      const len = Math.hypot(4, 1), tilt = { x: 0, y: 0, z: -Math.sin(Math.atan2(1, 4) / 2), w: Math.cos(Math.atan2(1, 4) / 2) };
      // A tilted floor and two walls. The floor's top runs from 1.4 down to 0.4.
      const lay = (hy: number, z: number, hz: number, up: number) => C.cuboid(len / 2, hy, hz).setRotation(tilt).setTranslation(-0.2425 * hy + 0.2425 * up, 0.9 - 0.9701 * hy + 0.9701 * up, z);
      return [lay(0.2, 0, 1, 0), lay(0.3, -0.825, 0.175, 0.6), lay(0.3, 0.825, 0.175, 0.6)];
    }
    if (part.base === 'mbend') {
      const out = [C.cuboid(1, 0.2, 1).setTranslation(0, 0.2, 0), C.cylinder(0.3, 0.36).setTranslation(-1, 0.7, 1)];
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) / 8) * (Math.PI / 2), r = 1.62 + 0.2;
        out.push(C.cuboid(0.2, 0.3, 0.19).setTranslation(-1 + r * Math.sin(a), 0.7, 1 - r * Math.cos(a)).setRotation({ x: 0, y: Math.sin(-a / 2), z: 0, w: Math.cos(-a / 2) }));
      }
      return out;
    }
    return boxesOf(part).map(([x, y, z, hx, hy, hz]) => C.cuboid(hx - 0.004, hy - 0.004, hz - 0.004).setTranslation(x, y, z));
  }
  private turnOf(b: Loose) { return { x: 0, y: Math.sin((b.r * Math.PI) / 4), z: 0, w: Math.cos((b.r * Math.PI) / 4) }; }

  // ---------- Snapped pieces ----------
  stand(b: Brick) {
    if (this.fixed.has(b.id)) return;
    const shapes = this.shapes(b);
    if (!shapes.length) return;
    const at = basePoint(b, HOLD), part = PART[b.p], smooth = part.group === 'marble', R = this.R;
    const body = this.w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z).setRotation(this.turnOf(b)));
    for (const s of shapes) {
      s.setFriction(smooth ? 0.02 : 0.6).setRestitution(smooth ? 0.05 : 0.3).setCollisionGroups(groups(G.world, 0xffff));
      if (smooth) s.setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitutionCombineRule(R.CoefficientCombineRule.Min);
      this.owner.set(this.w.createCollider(s, body).handle, b.id);
    }
    this.fixed.set(b.id, body);
  }
  unstand(id: number) {
    const body = this.fixed.get(id);
    if (!body) return;
    for (let i = 0; i < body.numColliders(); i++) this.owner.delete(body.collider(i).handle);
    this.w.removeRigidBody(body);
    this.fixed.delete(id);
  }
  /** Things that lay on a piece that is gone must notice. */
  wake() {
    for (const t of this.rubble.values()) if (!t.sunk) t.body.wakeUp();
    for (const c of this.cans) c.body.wakeUp();
    for (const b of this.balls) b.body.wakeUp();
  }

  // ---------- Loose pieces ----------
  loosen(b: Brick, vel: THREE.Vector3, spin: THREE.Vector3, at?: { pos: THREE.Vector3; rot: THREE.Quaternion }): Rubble {
    this.unstand(b.id);
    const part = PART[b.p], h = part.h / 2, R = this.R;
    // The body sits at the middle of the piece, so it tumbles naturally.
    const pos = at?.pos.clone() ?? basePoint(b), rot = at?.rot.clone() ?? new THREE.Quaternion().copy(this.turnOf(b) as THREE.Quaternion);
    if (!at) pos.y += h / 2;
    const body = this.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(rot).setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setLinearDamping(0.15).setAngularDamping(TUBES.has(part.base) ? 1.2 : 0.6).setCcdEnabled(vel.lengthSq() > 100));
    let shapes = this.shapes(b);
    if (!shapes.length) shapes = [R.ColliderDesc.cuboid(Math.max(0.2, part.w * 0.35), h / 2, Math.max(0.2, part.d * 0.35)).setTranslation(0, h / 2, 0)];
    const mass = massOf(part) / shapes.length;
    for (const s of shapes) {
      const t = s.translation;
      s.setTranslation(t.x, t.y - h / 2, t.z).setMass(mass).setFriction(0.65).setRestitution(0.22).setCollisionGroups(groups(G.loose, 0xffff));
      this.w.createCollider(s, body);
    }
    const t: Rubble = { b, h, body, pos, rot, was: pos.clone(), turned: rot.clone(), heavy: part.w * part.d * part.h > 8, sunk: false, drawn: false };
    this.rubble.set(b.id, t);
    return t;
  }
  /** Loose pieces stop taking part, ready to fly home. */
  settleAll() { for (const t of this.rubble.values()) if (!t.sunk) { this.w.removeRigidBody(t.body); t.sunk = true; } }
  forget() { this.settleAll(); this.rubble.clear(); }

  /** Boxes around heavy pieces that lie (nearly) still. Nub walks around these and can stand on them. */
  obstacles(near: THREE.Vector3): THREE.Box3[] {
    const out: THREE.Box3[] = [];
    for (const t of this.rubble.values()) {
      if (!t.heavy || t.sunk || t.pos.distanceToSquared(near) > 60) continue;
      const v = t.body.linvel();
      if (!t.body.isSleeping() && Math.hypot(v.x, v.y, v.z) > 0.5) continue;
      const p = PART[t.b.p], m = new THREE.Matrix4().makeRotationFromQuaternion(t.rot).elements;
      const half = [0, 1, 2].map((r) => (Math.abs(m[r]) * p.w) / 2 + (Math.abs(m[r + 4]) * t.h) / 2 + (Math.abs(m[r + 8]) * p.d) / 2);
      const e = new THREE.Vector3(half[0], half[1], half[2]);
      out.push(new THREE.Box3(t.pos.clone().sub(e), t.pos.clone().add(e)));
    }
    return out;
  }

  // ---------- Balls and targets ----------
  addBall(mesh: THREE.Mesh, vel: THREE.Vector3, o: { r: number; bounce: number; mass: number; power: number; life: number; kind?: 'marble' }): Ball {
    const R = this.R, p = mesh.position, marble = o.kind === 'marble';
    const body = this.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setLinvel(vel.x, vel.y, vel.z).setCcdEnabled(true).setGravityScale(marble ? 1 : 0.62).setLinearDamping(marble ? 0 : 0.12).setAngularDamping(marble ? 0.05 : 0.8));
    const c = this.w.createCollider(R.ColliderDesc.ball(o.r).setMass(o.mass).setRestitution(o.bounce).setFriction(marble ? 0.1 : 0.5).setRestitutionCombineRule(marble ? R.CoefficientCombineRule.Min : R.CoefficientCombineRule.Max)
      // A ball leaves Nub's hands before it can bump into Nub.
      .setCollisionGroups(groups(G.ball, 0xffff & ~G.nub)).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body);
    const ball: Ball = { mesh, body, r: o.r, kind: o.kind ?? 'ball', power: o.power, life: o.life, age: 0, vel: vel.clone(), was: p.clone(), pos: p.clone(), free: false };
    this.owner.set(c.handle, ball);
    this.balls.push(ball);
    return ball;
  }
  dropBall(b: Ball) {
    this.owner.delete(b.body.collider(0).handle);
    this.w.removeRigidBody(b.body);
    this.balls.splice(this.balls.indexOf(b), 1);
  }
  addCan(mesh: THREE.Object3D, r: number, h: number): Can {
    const p = mesh.position, R = this.R;
    const body = this.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + h / 2, p.z).setAngularDamping(0.4).setSleeping(true));
    this.w.createCollider(R.ColliderDesc.cylinder(h / 2, r).setMass(0.35).setFriction(0.7).setRestitution(0.1).setCollisionGroups(groups(G.loose, 0xffff)), body);
    const can: Can = { mesh, body, from: p.clone().setY(p.y + h / 2), h, down: false };
    this.cans.push(can);
    return can;
  }
  clearCans() { for (const c of this.cans) this.w.removeRigidBody(c.body); this.cans = []; }

  // ---------- Nub and vehicles ----------
  moveNub(p: THREE.Vector3 | null) {
    const at = p ? { x: p.x, y: p.y, z: p.z } : { x: 0, y: -50, z: 0 }, now = this.nub.translation();
    // Jumping to a new place must not shove everything on the way.
    if (Math.hypot(at.x - now.x, at.y - now.y, at.z - now.z) > 2) this.nub.setTranslation(at, true);
    this.nub.setNextKinematicTranslation(at);
  }
  setCar(bricks: Brick[], middle: THREE.Vector3) {
    this.dropCar();
    const R = this.R;
    this.car = this.w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(middle.x, middle.y, middle.z));
    for (const b of bricks) for (const s of this.shapes(b)) {
      const t = s.translation, a = (b.r * Math.PI) / 2, c = Math.cos(a), n = Math.sin(a), at = basePoint(b, HOLD);
      const q = new THREE.Quaternion().copy(this.turnOf(b) as THREE.Quaternion).multiply(new THREE.Quaternion(s.rotation.x, s.rotation.y, s.rotation.z, s.rotation.w));
      s.setTranslation(at.x - middle.x + t.x * c + t.z * n, at.y - middle.y + t.y, at.z - middle.z - t.x * n + t.z * c).setRotation(q).setFriction(0.3).setCollisionGroups(groups(G.car, G.loose | G.ball));
      this.w.createCollider(s, this.car);
    }
  }
  moveCar(p: THREE.Vector3, q: THREE.Quaternion) {
    if (!this.car) return;
    const now = this.car.translation();
    if (Math.hypot(p.x - now.x, p.y - now.y, p.z - now.z) > 3) this.car.setTranslation(p, true);
    this.car.setNextKinematicTranslation(p);
    this.car.setNextKinematicRotation(q);
  }
  dropCar() { if (this.car) this.w.removeRigidBody(this.car); this.car = undefined; }

  // ---------- Time ----------
  /** Move everything on, always in equal little steps, so fast and slow devices behave the same. */
  update(dt: number, touch: (t: Touch) => void) {
    this.spare = Math.min(this.spare + dt, STEP * 4);
    while (this.spare >= STEP) {
      this.spare -= STEP;
      for (const b of this.balls) {
        const v = b.body.linvel(), p = b.body.translation();
        b.vel.set(v.x, v.y, v.z);
        b.was.set(p.x, p.y, p.z);
        b.age += STEP;
        if (!b.free && b.age > 0.3) { b.free = true; b.body.collider(0).setCollisionGroups(groups(G.ball, 0xffff)); }
        if (b.kind === 'marble') this.nudge(b);
      }
      for (const t of this.rubble.values()) if (!t.sunk && !t.body.isSleeping()) { t.was.copy(t.pos); t.turned.copy(t.rot); }
      this.w.step(this.events);
      const hits: Touch[] = [];
      this.events.drainCollisionEvents((h1, h2, started) => {
        if (!started) return;
        const a = this.owner.get(h1), b = this.owner.get(h2);
        const ball = typeof a === 'object' ? a : typeof b === 'object' ? b : undefined, id = typeof a === 'number' ? a : typeof b === 'number' ? b : 0;
        if (ball && id) {
          const p = ball.body.translation(), v = ball.vel;
          // How hard it hit, which is how much the hit changed its speed.
          const now = ball.body.linvel();
          hits.push({ ball, id, at: new THREE.Vector3(p.x, p.y, p.z).addScaledVector(v, ball.r / Math.max(1, v.length())), speed: Math.hypot(now.x - v.x, now.y - v.y, now.z - v.z) });
        }
      });
      for (const h of hits) if (this.balls.includes(h.ball)) touch(h);
      for (const t of this.rubble.values()) if (!t.sunk && !t.body.isSleeping()) this.read(t);
    }
    // Draw between two steps, so movement is smooth on any screen.
    const k = this.spare / STEP;
    for (const b of this.balls) {
      const p = b.body.translation(), q = b.body.rotation();
      b.pos.set(p.x, p.y, p.z);
      b.mesh.position.lerpVectors(b.was, b.pos, k);
      b.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
    for (const c of this.cans) if (!c.body.isSleeping()) {
      const p = c.body.translation(), q = c.body.rotation();
      c.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      c.mesh.position.set(p.x, p.y, p.z).sub(HOLD.set(0, c.h / 2, 0).applyQuaternion(c.mesh.quaternion));
    }
    return k;
  }
  private read(t: Rubble) {
    const p = t.body.translation(), q = t.body.rotation();
    t.pos.set(p.x, p.y, p.z);
    t.rot.set(q.x, q.y, q.z, q.w);
    // Gone into the sea. It comes back with the magnet.
    if (p.y < -5) { this.w.removeRigidBody(t.body); t.sunk = true; }
  }
  /** Marbles never give up half way along a flat track. */
  private nudge(b: Ball) {
    const v = b.vel, flat = Math.hypot(v.x, v.z);
    if (!this.under(b) || flat < 0.05 || flat > 3.6) return;
    const k = Math.min(1.12, 3.6 / flat);
    b.body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true);
  }
  /** The snapped piece just below a ball. */
  under(b: Ball): number {
    const p = b.body.translation(), hit = this.w.castRay(new this.R.Ray(p, { x: 0, y: -1, z: 0 }), b.r + 0.25, true, undefined, groups(0xffff, G.world));
    const o = hit && this.owner.get(hit.collider.handle);
    return typeof o === 'number' ? o : 0;
  }
}
