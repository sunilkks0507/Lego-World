import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { World, type Brick } from '../src/core/grid';
import { PART, PARTS, TIPS, tipped } from '../src/core/parts';
import { Physics, boxesOf, type Rubble } from '../src/modes/physics';

const GRAVITY = [24, 9];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const run = (p: Physics, s: number, each?: () => void) => { for (let i = 0; i < s * 60; i++) { each?.(); p.update(1 / 60, () => {}); } };
const ball = (p: Physics, at: THREE.Vector3, vel: THREE.Vector3) => {
  const mesh = new THREE.Mesh();
  mesh.position.copy(at);
  return p.addBall(mesh, vel, { r: 0.34, bounce: 0.55, mass: 6, power: 1, life: 6 });
};
/** The lowest corner of a loose piece. */
const low = (t: Rubble) => {
  const q = PART[t.b.p];
  let y = Infinity;
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) y = Math.min(y, V((a * q.w) / 2, (b * t.h) / 2, (c * q.d) / 2).applyQuaternion(t.rot).y + t.pos.y);
  return y;
};
const brick = (p: string, x: number, y: number, z: number, r = 0): Brick => ({ id: 0, p, x, y, z, r, c: 0 });

beforeAll(async () => { expect(await Physics.load()).toBe(true); });

describe.each(GRAVITY)('physics with gravity %i', (g) => {
  it('lets ten balls in a row push the same fallen piece', () => {
    const p = new Physics(g), t = p.loosen({ ...brick('b24', 20, 0, 20), id: 1 }, V(0, 2, 0), V(0.5, 0, 0.3));
    run(p, 3);
    for (let i = 0; i < 10; i++) {
      const was = t.pos.clone(), a = i * 2.4;
      const b = ball(p, V(t.pos.x + Math.sin(a) * 4, 0.6, t.pos.z + Math.cos(a) * 4), V(-Math.sin(a) * 17, 0, -Math.cos(a) * 17));
      run(p, 1.5);
      p.dropBall(b);
      run(p, 1.5);
      expect(t.pos.distanceTo(was), `ball ${i + 1}`).toBeGreaterThan(0.25);
    }
    p.dispose();
  });

  it('piles pieces up without sinking, and lets them come to rest', () => {
    const p = new Physics(g);
    for (let i = 0; i < 40; i++) p.loosen({ ...brick(['b24', 'pillar', 'slope2', 'b11', 'p44', 'window~4x1x4'][i % 6], 20 + (i % 3), 2 + i * 3, 20 + (i % 2)), id: i + 1 }, V(), V(i % 3, 0, i % 2));
    run(p, 25);
    for (const t of p.rubble.values()) {
      if (t.sunk) continue;
      // Rounded and sloping pieces have corners of air, so their box may dip a little.
      expect(t.pos.y, t.b.p).toBeGreaterThan(t.b.p === 'slope2' ? 0.05 : 0.15);
      if (['b24', 'b11', 'p44'].includes(t.b.p)) expect(low(t), t.b.p).toBeGreaterThan(-0.06);
      expect(t.body.isSleeping(), t.b.p).toBe(true);
    }
    expect(Math.max(...[...p.rubble.values()].map((t) => t.pos.y))).toBeGreaterThan(1);
    p.dispose();
  });

  it('drops a piece when what it lay on is taken away', () => {
    const p = new Physics(g);
    p.stand({ ...brick('b24', 20, 0, 20), id: 1 });
    const t = p.loosen({ ...brick('b22', 21, 2, 20), id: 2 }, V(), V());
    run(p, 3);
    expect(t.pos.y).toBeGreaterThan(1.3);
    p.unstand(1);
    p.wake();
    run(p, 3);
    expect(t.pos.y).toBeLessThan(0.6);
    p.dispose();
  });

  it('lets a piece that lies on its side rest where it is, without sinking or jumping', () => {
    for (const part of PARTS) for (let t = 1; t < TIPS; t++) {
      const p = new Physics(g), b = { ...brick(tipped(part.id, t), 20, 0, 20), id: 1 }, r = p.loosen(b, V(0, 0, 0), V(0, 0, 0)), y = r.pos.y;
      let top = y;
      run(p, 0.5);
      top = Math.max(top, r.pos.y);
      expect(top, b.p).toBeLessThan(y + 0.25);
      expect(r.pos.y, b.p).toBeGreaterThan(0.05);
      p.dispose();
    }
  });

  it('sends balls through a doorway, in every size', () => {
    for (const id of Object.keys(PART).filter((k) => ['door', 'garage'].includes(PART[k].base) && !PART[k].tip)) {
      const p = new Physics(g), q = PART[id];
      p.stand({ ...brick(id, 20, 0, 20), id: 1 });
      const b = ball(p, V(20 + q.w / 2, 0.8, 16), V(0, 1, 15));
      run(p, 0.6);
      expect(b.pos.z, id).toBeGreaterThan(20 + q.d);
      p.dispose();
    }
  });

  it('lets Nub push small pieces', () => {
    const p = new Physics(g), t = p.loosen({ ...brick('b11', 20, 0, 20), id: 1 }, V(), V());
    p.moveNub(V(20.5, 0, 17));
    run(p, 1);
    let z = 17;
    run(p, 1, () => p.moveNub(V(20.5, 0, (z += 5 / 60))));
    expect(t.pos.z).toBeGreaterThan(22);
    p.dispose();
  });
});

describe('physics', () => {
  it('has a solid shape for every solid piece', () => {
    for (const q of PARTS.filter((x) => x.feel !== 'pass')) {
      const boxes = boxesOf(q);
      expect(boxes.length, q.id).toBeGreaterThan(0);
      for (const [x, y, z, hx, hy, hz] of boxes) {
        expect(Math.min(hx, hy, hz), q.id).toBeGreaterThan(0.01);
        expect(Math.max(Math.abs(x) + hx - q.w / 2, Math.abs(z) + hz - q.d / 2, y + hy - q.h / 2), q.id).toBeLessThan(0.01);
      }
    }
  });

  it('behaves the same on slow and fast screens', () => {
    const end = (dt: number) => {
      const p = new Physics(24), b = ball(p, V(20, 1, 20), V(10, 4, 3));
      for (let i = 0; i < Math.round(2 / dt); i++) p.update(dt, () => {});
      const at = b.pos.clone();
      p.dispose();
      return at;
    };
    expect(end(1 / 30).distanceTo(end(1 / 60))).toBeLessThan(0.3);
    expect(end(1 / 120).distanceTo(end(1 / 60))).toBeLessThan(0.3);
  });

  it('rolls a marble from the starter to the bell, whichever way the run points', () => {
    for (let r = 0; r < 4; r++) {
      const p = new Physics(24), w = new World();
      let far = 0;
      for (const id of ['mstart', 'mslide', 'mtrack', 'mbell']) {
        const q = PART[id], b = r === 0 ? brick(id, 16 + far, 0, 20) : r === 2 ? brick(id, 30 - far - q.w, 0, 20, 2) : r === 3 ? brick(id, 20, 0, 16 + far, 3) : brick(id, 20, 0, 30 - far - q.w, 1);
        p.stand(w.add({ ...b, id: undefined }));
        far += q.w;
      }
      const start = [...w.bricks.values()][0], a = (r * Math.PI) / 2, mesh = new THREE.Mesh();
      mesh.position.set(start.x + 1, 1.8, start.z + 1);
      const bell = [...w.bricks.values()][3], rang: number[] = [];
      p.addBall(mesh, V(Math.cos(a) * 3, 0, -Math.sin(a) * 3), { r: 0.34, bounce: 0.1, mass: 1.2, power: 0, life: 45, kind: 'marble' });
      for (let i = 0; i < 60 * 12; i++) p.update(1 / 60, (t) => rang.push(t.id));
      expect(rang, `turn ${r}`).toContain(bell.id);
      p.dispose();
    }
  });
});
