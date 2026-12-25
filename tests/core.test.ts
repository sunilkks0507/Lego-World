import { describe, expect, it } from 'vitest';
import { World, groupPiece, singlePiece, eachCell, type Hit } from '../src/core/grid';
import { MODELS, starterTown, stepsOf } from '../src/core/models';
import { IDEAS } from '../src/core/ideas';
import { PART } from '../src/core/parts';
import { freshSave, pack, parseSave, unpack } from '../src/core/store';

const top = (x: number, y: number, z: number): Hit => ({ x, y, z, n: [0, 1, 0], px: x + 0.5, pz: z + 0.5, dist: 1 });

describe('models', () => {
  for (const m of MODELS) {
    it(`${m.name} can be built in order, with every piece held up from below`, () => {
      const w = new World();
      for (const step of stepsOf(m)) for (const b of step) {
        expect(w.fits(b), `${b.p} at ${b.x},${b.y},${b.z} overlaps`).toBe(true);
        const held = b.y === 0 || !eachCell(b, (x, y, z) => !w.at(x, y - 1, z));
        expect(held, `${b.p} at ${b.x},${b.y},${b.z} floats`).toBe(true);
        w.add(b);
      }
      expect(w.floating().size).toBe(0);
    });
    it(`${m.name} survives being turned`, () => {
      for (const r of [1, 2, 3]) {
        const w = new World();
        for (const b of groupPiece(m.bricks, r).items) { expect(w.fits(b)).toBe(true); w.add(b); }
        expect(w.floating().size).toBe(0);
      }
    });
  }
  it('starter town has no overlaps', () => {
    const w = new World();
    for (const b of starterTown()) { expect(w.fits(b), `${b.p} at ${b.x},${b.y},${b.z}`).toBe(true); w.add(b); }
    expect(w.floating().size).toBe(0);
  });
});

describe('snapping', () => {
  it('rests on the ground and stacks on top', () => {
    const w = new World();
    const piece = singlePiece('b22', 0, 0);
    expect(w.settle(piece, top(10, -1, 10))?.y).toBe(0);
    w.add({ p: 'b22', x: 10, y: 0, z: 10, r: 0, c: 0 });
    expect(w.settle(piece, top(10, 1, 10))?.y).toBe(2);
  });
  it('slides up when something is in the way', () => {
    const w = new World();
    w.add({ p: 'b22', x: 11, y: 0, z: 10, r: 0, c: 0 });
    expect(w.settle(singlePiece('b24', 0, 0), top(9, -1, 10))?.y).toBe(2);
  });
  it('drops to the ground when it has nothing to hold at the side', () => {
    const w = new World();
    w.add({ p: 'b11', x: 10, y: 0, z: 10, r: 0, c: 0 });
    w.add({ p: 'b11', x: 10, y: 2, z: 10, r: 0, c: 0 });
    const hit: Hit = { x: 10, y: 2, z: 10, n: [1, 0, 0], px: 11, pz: 10.5, dist: 1 };
    expect(w.settle(singlePiece('b11', 0, 0), hit)).toEqual({ x: 11, y: 0, z: 10 });
  });
  it('stays on the island at the edge', () => {
    expect(new World().settle(singlePiece('b24', 0, 0), top(47, -1, 47))).toEqual({ x: 44, y: 0, z: 46 });
  });
  it('places whole models on uneven ground without overlap', () => {
    const w = new World();
    w.add({ p: 'b11', x: 12, y: 0, z: 12, r: 0, c: 0 });
    const piece = groupPiece(MODELS[0].bricks, 1);
    const at = w.settle(piece, top(12, 1, 12))!;
    expect(at.y).toBe(2);
    for (const b of piece.items) expect(w.fits({ ...b, x: b.x + at.x, y: b.y + at.y, z: b.z + at.z })).toBe(true);
  });
});

describe('ray casting', () => {
  it('finds the ground, the top and the side of a brick', () => {
    const w = new World();
    const b = w.add({ p: 'b22', x: 10, y: 0, z: 10, r: 0, c: 0 });
    expect(w.cast(5.5, 20, 5.5, 0, -1, 0)).toMatchObject({ x: 5, y: -1, z: 5, n: [0, 1, 0] });
    const t = w.cast(10.5, 20, 10.5, 0, -1, 0)!;
    expect(w.at(t.x, t.y, t.z)).toBe(b.id);
    expect(t.dist).toBeCloseTo(19);
    expect(w.cast(20, 0.6, 10.5, -1, 0, 0)).toMatchObject({ x: 11, y: 1, n: [1, 0, 0] });
    expect(w.cast(20, 5, 10.5, 1, 0, 0)).toBeNull();
  });
  it('passes under an arch', () => {
    const w = new World();
    w.add({ p: 'arch', x: 10, y: 0, z: 10, r: 0, c: 0 });
    expect(w.cast(12, 0.5, 20, 0, 0, -1)).toBeNull();
    expect(w.cast(12, 1.8, 20, 0, 0, -1)).not.toBeNull();
  });
});

describe('falling', () => {
  it('knows what is left hanging when a support goes', () => {
    const w = new World();
    const a = w.add({ p: 'b11', x: 1, y: 0, z: 1, r: 0, c: 0 });
    const b = w.add({ p: 'b14', x: 1, y: 2, z: 1, r: 0, c: 0 });
    expect(w.floating().size).toBe(0);
    w.remove(a.id);
    expect([...w.floating()]).toEqual([b.id]);
  });
});

describe('ideas and saves', () => {
  it('ideas use real pieces and start unfinished', () => {
    for (const i of IDEAS) { expect(PART[i.icon]).toBeTruthy(); expect(i.count([])).toBeLessThan(i.goal); }
  });
  it('round-trips a world', () => {
    const t = starterTown();
    expect(unpack(JSON.parse(JSON.stringify(pack(t))))).toEqual(t);
  });
  it('opens a fresh game when the save is damaged', () => {
    for (const bad of [null, '', '{', '{"worlds":[]}', 'null']) expect(parseSave(bad).worlds.length).toBe(1);
    const s = freshSave();
    expect(parseSave(JSON.stringify({ ...s, gems: 4 })).gems).toBe(4);
  });
});
