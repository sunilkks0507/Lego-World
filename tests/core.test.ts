import { openSurprise } from '../src/core/surprise';
import { COLORS, noteOf } from '../src/core/parts';
import { stickerOf } from '../src/core/store';
import { describe, expect, it } from 'vitest';
import { World, groupPiece, singlePiece, splitFilm, type Hit } from '../src/core/grid';
import { MODELS, sameBuild, starterTown, stepsOf } from '../src/core/models';
import { drives, vehicleFrom } from '../src/core/vehicle';
import { IDEAS } from '../src/core/ideas';
import { PART, PARTS } from '../src/core/parts';
import { doneIn, inLevel, levelOpen, modelOpen, newLevels, nextModel, toGo } from '../src/core/levels';
import { addStamps, readWorldFile, worldFile } from '../src/core/backup';
import { compareBuild } from '../src/core/compare';
import { WISHES, granted } from '../src/core/wishes';
import { canResize, resize } from '../src/core/parts';
import { mirrorOf } from '../src/core/grid';
import { MODEL } from '../src/core/models';
import { freshSave, pack, parseSave, unpack } from '../src/core/store';

const top = (x: number, y: number, z: number): Hit => ({ x, y, z, n: [0, 1, 0], px: x + 0.5, py: (y + 1), pz: z + 0.5, dist: 1 });

describe('models', () => {
  for (const m of MODELS) {
    it(`${m.name} can be built in order, with every piece holding on to something`, () => {
      const w = new World();
      for (const step of stepsOf(m)) for (const b of step) {
        expect(w.fits(b), `${b.p} at ${b.x},${b.y},${b.z} overlaps`).toBe(true);
        expect(w.connected(b), `${b.p} at ${b.x},${b.y},${b.z} floats`).toBe(true);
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
    const hit: Hit = { x: 10, y: 2, z: 10, n: [1, 0, 0], px: 11, py: 3, pz: 10.5, dist: 1 };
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

describe('clip-on pieces', () => {
  it('a wheel holds on to the side of a raised brick, and a plain brick does not', () => {
    const w = new World();
    w.add({ p: 'pillar', x: 10, y: 0, z: 10, r: 0, c: 0 });
    w.add({ p: 'b24', x: 10, y: 6, z: 10, r: 0, c: 0 });
    const hit: Hit = { x: 12, y: 6, z: 11, n: [0, 0, 1], px: 12.5, py: 7, pz: 12, dist: 1 };
    const at = w.settle(singlePiece('wheel', 0, 0), hit)!;
    expect(at).toEqual({ x: 12, y: 6, z: 12 });
    expect(w.settle(singlePiece('b12', 0, 0), hit)!.y).toBe(0);
    w.add({ p: 'wheel', ...at, r: 0, c: 0 });
    expect(w.floating().size).toBe(0);
    w.remove(1);
    expect(w.floating().size).toBe(2);
  });
});

describe('pieces', () => {
  it('have unique ids and at least one solid cell', () => {
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    for (const p of PARTS) expect(new World().fits({ p: p.id, x: 5, y: 0, z: 5, r: 1, c: 0 })).toBe(true);
  });
});

describe('copying a model', () => {
  it('spots a perfect copy however it is turned or placed, and only then', () => {
    const m = MODELS[1].bricks;
    const turned = groupPiece(m, 3).items.map((b) => ({ ...b, x: b.x + 9, z: b.z + 4 }));
    expect(sameBuild(turned, m)).toBe(true);
    expect(sameBuild(turned.slice(1), m)).toBe(false);
    expect(sameBuild(turned.map((b, i) => (i ? b : { ...b, c: 13 })), m)).toBe(false);
    expect(sameBuild([], m)).toBe(false);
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
    // A save from before "Copy a model" existed.
    const { copied: _a, copies: _b, ...old } = s;
    expect(parseSave(JSON.stringify(old))).toMatchObject({ copied: [], copies: {} });
  });
});

describe('driving', () => {
  it('lets the vehicles in the big models drive off on their own', () => {
    for (const [id, most] of [['bridge', 20], ['airport', 20], ['space', 12], ['train', 40]] as const) {
      const w = new World();
      for (const b of MODEL[id].bricks) w.add({ ...b, x: b.x + 6, z: b.z + 6 });
      for (const b of w.bricks.values()) if (drives(b) && b.p !== 'sail') expect(vehicleFrom(w, b)?.bricks.length ?? 999, `${id} ${b.p}`).toBeLessThan(most);
    }
  });
  const place = (id: string, r: number, extra: Parameters<World['add']>[0][] = []) => {
    const w = new World();
    for (const b of extra) w.add(b);
    for (const b of groupPiece(MODELS.find((m) => m.id === id)!.bricks, r).items) w.add({ ...b, x: b.x + 10, y: b.y + (extra.length ? 1 : 0), z: b.z + 10 });
    return w;
  };
  const first = (w: World) => [...w.bricks.values()].find(drives)!;
  it('takes the whole model, knows what it is and which way it faces', () => {
    for (const [id, kind] of [['car', 'car'], ['bike', 'car'], ['truck', 'car'], ['plane', 'plane'], ['boat', 'boat']]) for (const r of [0, 1, 2, 3]) {
      const w = place(id, r);
      const v = vehicleFrom(w, first(w))!;
      expect(v.kind, id).toBe(kind);
      expect(v.bricks.length, id).toBe(w.bricks.size);
      expect(v.front, id).toBe(r);
    }
  });
  it('leaves the road and the house next door behind', () => {
    const w = place('car', 0, [{ p: 'p66', x: 9, y: 0, z: 9, r: 0, c: 0 }, { p: 'p66', x: 15, y: 0, z: 9, r: 0, c: 0 }]);
    w.add({ p: 'b24', x: 11, y: 1, z: 14, r: 0, c: 0 });
    const v = vehicleFrom(w, first(w))!;
    expect(v.bricks.length).toBe(w.bricks.size - 3);
  });
});

describe('build movie', () => {
  it('films the child’s pieces in order, with the starter town already standing', () => {
    const w = new World();
    for (const b of starterTown()) w.add(b);
    const n = w.bricks.size;
    const a = w.add({ p: 'b22', x: 30, y: 0, z: 40, r: 0, c: 0 });
    w.add({ p: 'b22', x: 33, y: 0, z: 40, r: 0, c: 0 });
    // Painting puts a piece at the end of the list, but it keeps its place in the film.
    w.remove(a.id); w.add({ ...a, c: 3 });
    const { set, film } = splitFilm([...w.bricks.values()]);
    expect(set.length).toBe(n);
    expect(film.map((b) => b.x)).toEqual([30, 33]);
  });
  it('films everything when it is all ready-made models', () => {
    const w = new World();
    for (const b of MODELS[0].bricks) w.add({ ...b, s: 1 });
    expect(splitFilm([...w.bricks.values()]).film.length).toBe(MODELS[0].bricks.length);
  });
});

describe('surprise box, music and stickers', () => {
  it('always gives three different real pieces in three colours', () => {
    for (let i = 0; i < 300; i++) {
      const s = openSurprise();
      expect(s.every((x) => PART[x.p] && COLORS[x.c])).toBe(true);
      expect(new Set(s.map((x) => x.p)).size).toBe(3);
      expect(new Set(s.map((x) => x.c)).size).toBe(3);
    }
  });
  it('plays a higher note for each colour in turn', () => {
    const notes = COLORS.map((_, i) => noteOf(i));
    expect(notes.slice(0, 8)).toEqual([0, 2, 4, 5, 7, 9, 11, 12]);
    expect(notes.every((n, i) => !i || n > notes[i - 1])).toBe(true);
  });
  it('gives a sticker once, and gold for building both ways', () => {
    const s = freshSave();
    expect(stickerOf(s, 'duck')).toBe(0);
    s.copied.push('duck');
    expect(stickerOf(s, 'duck')).toBe(1);
    s.models.push('duck');
    expect(stickerOf(s, 'duck')).toBe(2);
  });
  it('gives older saves an animal friend', () => {
    const old = JSON.parse(JSON.stringify(freshSave()));
    delete old.pet;
    expect(parseSave(JSON.stringify(old)).pet).toBe('pup');
  });
});

describe('levels', () => {
  it('has ten models in each level, and harder ones are bigger', () => {
    const sizes = [1, 2, 3].map((l) => inLevel(l).map((m) => m.bricks.length));
    expect(sizes.map((s) => s.length)).toEqual([10, 10, 10]);
    expect(Math.max(...sizes[0])).toBeLessThanOrEqual(16);
    expect(Math.min(...sizes[1])).toBeGreaterThanOrEqual(17);
    expect(Math.max(...sizes[1])).toBeLessThanOrEqual(40);
    expect(Math.min(...sizes[2])).toBeGreaterThanOrEqual(75);
    expect(Math.max(...sizes[2])).toBeLessThanOrEqual(200);
  });
  it('gives every piece of a big model to one named part', () => {
    for (const m of MODELS.filter((x) => x.parts)) {
      expect(m.parts!.reduce((n, q) => n + q.count, 0), m.id).toBe(m.bricks.length);
      expect(m.parts!.every((q) => q.name && q.count > 0), m.id).toBe(true);
    }
    expect(inLevel(3).every((m) => m.parts)).toBe(true);
  });
  it('opens medium after three easy models and difficult after four medium ones', () => {
    const s = freshSave();
    expect([1, 2, 3].map((l) => levelOpen(s, l))).toEqual([true, false, false]);
    s.models.push('cake', 'duck');
    s.copied.push('duck');
    expect(toGo(s, 2)).toBe(1);
    expect(newLevels(s)).toEqual([]);
    s.copied.push('cat');
    expect(newLevels(s)).toEqual([2]);
    expect(newLevels(s)).toEqual([]);
    s.models.push('boat', 'truck', 'dino', 'robot');
    expect(doneIn(s, 2)).toBe(4);
    expect(newLevels(s)).toEqual([3]);
  });
  it('never closes a model that was started or finished, and a grown-up can open them all', () => {
    const s = freshSave();
    expect(modelOpen(s, MODEL.tower)).toBe(false);
    s.models.push('tower');
    s.copies.robot = pack(MODEL.robot.bricks.slice(0, 3));
    s.guides.castle = { step: 1, got: [] };
    for (const id of ['tower', 'robot', 'castle']) expect(modelOpen(s, MODEL[id]), id).toBe(true);
    expect(modelOpen(s, MODEL.boat)).toBe(false);
    expect(nextModel(s, s.models, MODEL.cake)!.level).toBe(1);
    s.allOpen = true;
    expect(MODELS.every((m) => modelOpen(s, m))).toBe(true);
  });
  it('opens a save from before there were levels', () => {
    const { stamps: _a, guides: _b, allOpen: _c, badges: _d, wishes: _e, rounds: _f, ...old } = freshSave();
    const s = parseSave(JSON.stringify({ ...old, models: ['cake', 'cat', 'car', 'tower'] }));
    expect([s.stamps, s.guides, s.wishes, s.rounds]).toEqual([[], {}, [], 0]);
    expect(newLevels(s)).toEqual([2]);
    expect(modelOpen(s, MODEL.tower)).toBe(true);
  });
});

describe('sizes', () => {
  const sized = Object.values(PART).filter((q) => canResize(q.id));
  it('can be placed, turned, saved and loaded in every size', () => {
    expect(sized.length).toBeGreaterThan(100);
    for (const q of sized) for (const r of [0, 1, 2, 3]) {
      const w = new World(), b = { p: q.id, x: 12, y: 0, z: 12, r, c: 3 };
      expect(w.fits(b), q.id).toBe(true);
      w.add(b);
      expect(unpack(JSON.parse(JSON.stringify(pack(w.bricks.values()))))).toEqual([b]);
    }
  });
  it('grows and shrinks back to where it began', () => {
    for (const base of ['door', 'window', 'garage', 'slope2', 'tree']) {
      const up = resize(base, 'bigger')!;
      expect(PART[up].h).toBeGreaterThan(PART[base].h);
      expect(resize(up, 'smaller')).toBe(base);
    }
    expect(resize('b24', 'bigger')).toBeNull();
  });
});

describe('mirror', () => {
  it('mirrors every piece, and mirroring twice changes nothing', () => {
    for (const q of PARTS) for (const r of [0, 1, 2, 3]) {
      const b = { p: q.id, x: 5, y: 0, z: 9, r, c: 1 };
      expect(mirrorOf(mirrorOf(b)), `${q.id} ${r}`).toEqual(b);
      const w = new World();
      w.add(b);
      expect(w.fits(mirrorOf(b)), q.id).toBe(true);
    }
  });
});

describe('what is different', () => {
  it('finds missing and extra pieces, wherever the copy stands', () => {
    const m = MODEL.duck.bricks, mine = m.map((b, i) => ({ ...b, id: i + 1, x: b.x + 9, z: b.z + 4 }));
    expect(compareBuild(mine, m)).toMatchObject({ extra: [], missing: [] });
    expect(compareBuild(mine.slice(1), m).missing.length).toBe(1);
    const odd = compareBuild(mine.map((b, i) => (i === 3 ? { ...b, c: 13 } : b)), m);
    expect([odd.extra.length, odd.missing.length]).toEqual([1, 1]);
  });
});

describe('wishes', () => {
  it('start ungranted and only ask for pieces that exist', () => {
    for (const w of WISHES) {
      expect(granted(w, []), w.id).toBe(false);
      for (const [p] of w.show) expect(PART[p], `${w.id} ${p}`).toBeTruthy();
      expect(w.needs([]).length).toBeGreaterThanOrEqual(1);
    }
    expect(new Set(WISHES.map((w) => w.id)).size).toBe(WISHES.length);
  });
  it('comes true with the right pieces', () => {
    const door = (c: number, p = 'door~3x1x6') => [{ id: 1, p, x: 0, y: 0, z: 0, r: 0, c }];
    const w = WISHES.find((x) => x.id === 'reddoor')!;
    expect([granted(w, door(0)), granted(w, door(4)), granted(w, door(0, 'door'))]).toEqual([true, false, false]);
  });
});

describe('world files', () => {
  it('brings back the same world, with the child’s own models', () => {
    const s = freshSave(), w = { ...s.worlds[0], night: true, weather: 'snow' as const };
    s.stamps.push({ id: 'a', bricks: pack(MODEL.duck.bricks) });
    const got = readWorldFile(worldFile(w, s.stamps))!;
    expect(got.world).toMatchObject({ theme: w.theme, night: true, weather: 'snow', bricks: w.bricks });
    expect(got.world.id).not.toBe(w.id);
    addStamps(s, got.stamps);
    expect(s.stamps.length).toBe(1);
    const other = freshSave();
    addStamps(other, got.stamps);
    expect(other.stamps[0].bricks).toEqual(s.stamps[0].bricks);
  });
  it('turns away damaged and foreign files', () => {
    for (const t of ['', '{', 'null', '[]', '{"game":"other","bricks":[]}', '{"game":"snapton"}', '{"game":"snapton","bricks":[["nope",0,0,0,0,0]]}']) expect(readWorldFile(t), t).toBeNull();
    const got = readWorldFile(JSON.stringify({ game: 'snapton', theme: '<b>', bricks: [['b11', 1, 0, 1, 0, 0], ['b11', 99, 0, 1, 0, 0], ['__proto__', 1, 0, 1, 0, 0], ['b11', 1, 0, 1.5, 0, 0]] }))!;
    expect(got.world.theme).toBe('meadow');
    expect(got.world.bricks.length).toBe(1);
  });
});
