import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { World, eachCell, footprint, mirrorOf, type Loose } from '../src/core/grid';
import { PART, PARTS, TIPS, flat, resize, tipped } from '../src/core/parts';
import { pack, unpack } from '../src/core/store';
import { geometryOf } from '../src/render/geometry';
import { matrixOf } from '../src/render/bricks';

const all = (r = [0, 1, 2, 3]) => PARTS.flatMap((p) => Array.from({ length: TIPS }, (_, t) => r.map((q): Loose => ({ p: tipped(p.id, t), x: 20, y: 6, z: 20, r: q, c: 0 }))).flat());
const cells = (b: Loose) => { const out: string[] = []; eachCell(b, (x, y, z) => { out.push(`${x},${y},${z}`); }); return out.sort(); };

describe('tipping pieces over', () => {
  it('gives every piece 24 different ways to lie, and tipping six times brings it back', () => {
    for (const p of PARTS) {
      let id = p.id;
      const seen = new Set<string>();
      for (let i = 0; i < TIPS; i++) { seen.add(id); id = tipped(id, PART[id].tip + 1); }
      expect(seen.size).toBe(TIPS);
      expect(id).toBe(p.id);
    }
  });

  it('draws every piece inside the space it takes up, whichever way it lies', () => {
    const v = new THREE.Vector3();
    for (const b of all()) {
      const part = PART[b.p], own = PART[flat(b.p)], [w, d] = footprint(part, b.r), m = matrixOf(b);
      // The corners of the solid box, without studs.
      const box = new THREE.Box3();
      for (const x of [-own.w / 2, own.w / 2]) for (const y of [0, own.h / 2]) for (const z of [-own.d / 2, own.d / 2]) box.expandByPoint(v.set(x, y, z).applyMatrix4(m));
      const e = 0.001, name = `${b.p} r${b.r}`;
      expect(box.min.x, name).toBeGreaterThan(b.x - e); expect(box.max.x, name).toBeLessThan(b.x + w + e);
      expect(box.min.y, name).toBeCloseTo(b.y / 2, 3); expect(box.max.y, name).toBeCloseTo((b.y + part.h) / 2, 3);
      expect(box.min.z, name).toBeGreaterThan(b.z - e); expect(box.max.z, name).toBeLessThan(b.z + d + e);
    }
  });

  it('fills the same cells as the piece that is drawn there', () => {
    const v = new THREE.Vector3();
    for (const b of all()) {
      const own = PART[flat(b.p)], m = matrixOf(b), want = new Set<string>();
      for (let x = 0; x < own.w; x++) for (let y = 0; y < own.h; y++) for (let z = 0; z < own.d; z++) {
        if (own.mask && !own.mask(x, y, z)) continue;
        // A point in each quarter of the cell, because a stud is two half-bricks high.
        for (const fx of [0.25, 0.75]) for (const fz of [0.25, 0.75]) {
          v.set(x + fx - own.w / 2, (y + 0.5) / 2, z + fz - own.d / 2).applyMatrix4(m);
          want.add(`${Math.floor(v.x)},${Math.floor(v.y * 2)},${Math.floor(v.z)}`);
        }
      }
      expect(cells(b), `${b.p} r${b.r}`).toEqual([...want].sort());
    }
  });

  it('mirrors a piece that lies on its side to the matching place', () => {
    for (const b of all()) {
      const m = mirrorOf(b), name = `${b.p} r${b.r}`;
      expect(cells(m), name).toEqual(cells(b).map((c) => { const [x, y, z] = c.split(',').map(Number); return `${47 - x},${y},${z}`; }).sort());
      expect(mirrorOf(m), name).toEqual(b);
    }
  });
  it('mirrors what a slope and a wheel look like, not only where they are', () => {
    const v = new THREE.Vector3();
    for (const p of ['slope2', 'stairs', 'light', 'seat', 'chair', 'wingl', 'mslide']) for (let t = 0; t < TIPS; t++) for (const r of [0, 1, 2, 3]) {
      const b = { p: tipped(p, t), x: 20, y: 6, z: 20, r, c: 0 }, o = mirrorOf(b);
      const boxOf = (q: Loose, flip: boolean) => {
        const a = geometryOf(q.p).tint.attributes.position, m = matrixOf(q), s = new THREE.Vector3();
        for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a as THREE.BufferAttribute, i).applyMatrix4(m); s.add(flip ? v.setX(48 - v.x) : v); }
        return s.divideScalar(a.count);
      };
      expect(boxOf(o, false).distanceTo(boxOf(b, true)), `${b.p} r${r}`).toBeLessThan(0.03);
    }
  });

  it('changes size without standing up again, and survives a save', () => {
    expect(resize('door^4', 'bigger')).toBe('door~3x1x6^4');
    const b: Loose[] = [{ p: 'door~3x1x6^4', x: 3, y: 0, z: 3, r: 2, c: 1 }];
    expect(unpack(JSON.parse(JSON.stringify(pack(b))))).toEqual(b);
  });

  it('lets a piece that lies on its side hold on to a wall', () => {
    const w = new World();
    for (const y of [0, 2, 4]) w.add({ p: 'b24', x: 10, y, z: 10, r: 0, c: 0 });
    expect(w.connected({ p: 'tile2^1', x: 10, y: 2, z: 12, r: 0, c: 2 })).toBe(true);
    w.add({ p: 'tile2^1', x: 10, y: 2, z: 12, r: 0, c: 2 });
    expect(w.floating().size).toBe(0);
  });
});
