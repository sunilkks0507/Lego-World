import { PART, tipped, type Part } from './parts';

/** A placed piece. x/z are studs, y is half-bricks, r is quarter turns, c is a colour index. */
export interface Brick {
  id: number;
  p: string;
  x: number;
  y: number;
  z: number;
  r: number;
  c: number;
  /** 1 when the piece came with a ready-made model, so it does not count towards ideas. */
  s?: 1;
}
export type Loose = Omit<Brick, 'id'>;

export const SIZE = 48;
export const TOP = 64;
export const MAX_BRICKS = 3000;

export interface Hit {
  x: number;
  y: number;
  z: number;
  n: [number, number, number];
  /** Exact point on the surface. */
  px: number;
  /** Height, in half-bricks. */
  py: number;
  pz: number;
  dist: number;
}

export const footprint = (part: Part, r: number): [number, number] => (r % 2 ? [part.d, part.w] : [part.w, part.d]);

/** Turn a cell of an unrotated w × d box by r quarter turns. */
export function turnCell(x: number, z: number, w: number, d: number, r: number): [number, number] {
  switch (r & 3) {
    case 1: return [z, w - 1 - x];
    case 2: return [w - 1 - x, d - 1 - z];
    case 3: return [d - 1 - z, x];
    default: return [x, z];
  }
}

export function eachCell(b: Loose, fn: (x: number, y: number, z: number) => boolean | void): boolean {
  const part = PART[b.p];
  for (let y = 0; y < part.h; y++)
    for (let z = 0; z < part.d; z++)
      for (let x = 0; x < part.w; x++) {
        if (part.mask && !part.mask(x, y, z)) continue;
        const [tx, tz] = turnCell(x, z, part.w, part.d, b.r);
        if (fn(b.x + tx, b.y + y, b.z + tz) === false) return false;
      }
  return true;
}

/** A group of pieces that is placed as one: a single brick or a whole model. */
export interface Piece {
  items: Loose[];
  w: number;
  d: number;
  h: number;
}

export function singlePiece(p: string, r: number, c: number): Piece {
  const [w, d] = footprint(PART[p], r);
  return { items: [{ p, x: 0, y: 0, z: 0, r, c }], w, d, h: PART[p].h };
}

/** Where a piece's own x, y and z point once it is tipped and turned, as three rows of a matrix. */
type Way = number[][];
const times = (a: Way, b: Way): Way => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
const COS = [1, 0, -1, 0], SIN = [0, 1, 0, -1];
const turned = (r: number): Way => [[COS[r & 3], 0, SIN[r & 3]], [0, 1, 0], [-SIN[r & 3], 0, COS[r & 3]]];
/** The turn that lays a piece on each of its sides. */
export const LEAN: Way[] = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, -1]],
  [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
];
const wayOf = (tip: number, r: number) => times(turned(r), LEAN[tip]);
const WAYS = new Map(LEAN.flatMap((_, tip) => [0, 1, 2, 3].map((r) => [wayOf(tip, r).join(), { tip, r }] as const)));

/** Where a piece goes in a mirror that stands across the middle of the island. */
export function mirrorOf<T extends Loose>(b: T): T {
  const part = PART[b.p], [w] = footprint(part, b.r);
  // In a mirror every x is the other way round. What the piece itself looks like in a mirror is a turn by `flip`.
  const seen = wayOf(part.tip, b.r).map((row, i) => row.map((v, j) => ((i === 0) !== (j === 0) ? -v : v)));
  const { tip, r } = WAYS.get(times(seen, turned(part.flip)).map((row) => row.map((v) => v + 0)).join())!;
  return { ...b, p: tipped(part.twin ?? b.p, tip), x: SIZE - b.x - w, r };
}

/** The size of a group of pieces that starts at 0,0. */
export function boundsOf(items: Loose[]): { w: number; d: number; h: number } {
  let w = 0, d = 0, h = 0;
  for (const b of items) {
    const [bw, bd] = footprint(PART[b.p], b.r);
    w = Math.max(w, b.x + bw); d = Math.max(d, b.z + bd); h = Math.max(h, b.y + PART[b.p].h);
  }
  return { w, d, h };
}

/** Shift items so they start at 0,0 and turn them together by r quarter turns. */
export function groupPiece(items: Loose[], r: number): Piece {
  let out = items.map((b) => ({ ...b }));
  const box = () => {
    let x0 = Infinity, z0 = Infinity, y0 = Infinity, x1 = -Infinity, z1 = -Infinity, y1 = -Infinity;
    for (const b of out) {
      const [w, d] = footprint(PART[b.p], b.r);
      x0 = Math.min(x0, b.x); z0 = Math.min(z0, b.z); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + w); z1 = Math.max(z1, b.z + d); y1 = Math.max(y1, b.y + PART[b.p].h);
    }
    return { x0, z0, y0, w: x1 - x0, d: z1 - z0, h: y1 - y0 };
  };
  let bb = box();
  for (const b of out) { b.x -= bb.x0; b.z -= bb.z0; b.y -= bb.y0; }
  for (let i = 0; i < (r & 3); i++) {
    const w = bb.w;
    out = out.map((b) => {
      const [bw] = footprint(PART[b.p], b.r);
      return { ...b, x: b.z, z: w - b.x - bw, r: (b.r + 1) & 3 };
    });
    bb = box();
  }
  return { items: out, w: bb.w, d: bb.d, h: bb.h };
}

/** The four sideways neighbours of a cell. */
export const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const key = (x: number, y: number, z: number) => x + SIZE * (z + SIZE * y);
const inside = (x: number, y: number, z: number) =>
  x >= 0 && z >= 0 && y >= 0 && x < SIZE && z < SIZE && y < TOP;

export class World {
  bricks = new Map<number, Brick>();
  private occ = new Int32Array(SIZE * SIZE * TOP);
  private next = 1;

  at(x: number, y: number, z: number): number {
    return inside(x, y, z) ? this.occ[key(x, y, z)] : 0;
  }

  brickAt(x: number, y: number, z: number): Brick | undefined {
    return this.bricks.get(this.at(x, y, z));
  }

  fits(b: Loose): boolean {
    return eachCell(b, (x, y, z) => inside(x, y, z) && !this.occ[key(x, y, z)]);
  }

  /** True if the piece would rest on the ground or hold on to another piece. */
  connected(b: Loose): boolean {
    if (b.y === 0) return true;
    const clip = PART[b.p].clip;
    return !eachCell(b, (x, y, z) => !(this.at(x, y - 1, z) || this.at(x, y + 1, z) || (clip && SIDES.some(([i, k]) => this.at(x + i, y, z + k)))));
  }

  add(b: Loose & { id?: number }): Brick {
    const brick: Brick = { ...b, id: b.id ?? this.next };
    this.next = Math.max(this.next, brick.id + 1);
    this.bricks.set(brick.id, brick);
    eachCell(brick, (x, y, z) => { this.occ[key(x, y, z)] = brick.id; });
    return brick;
  }

  remove(id: number): Brick | undefined {
    const b = this.bricks.get(id);
    if (!b) return;
    eachCell(b, (x, y, z) => { this.occ[key(x, y, z)] = 0; });
    this.bricks.delete(id);
    return b;
  }

  clear() {
    this.bricks.clear();
    this.occ.fill(0);
  }

  clone(): World {
    const w = new World();
    for (const b of this.bricks.values()) w.add(b);
    return w;
  }

  /** Walk a ray through the grid. Directions and origins are in world units (1 stud, 1 brick high = 1). */
  cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist = 400): Hit | null {
    // Half-brick cells: double the vertical axis so every cell is a unit cube.
    const o = [ox, oy * 2, oz];
    const d = [dx, dy * 2, dz];
    const hi = [SIZE, TOP, SIZE];
    let t0 = 0, t1 = maxDist, axis = 1;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) {
        if (o[i] < 0 || o[i] > hi[i]) return null;
        continue;
      }
      let a = (0 - o[i]) / d[i], b = (hi[i] - o[i]) / d[i];
      if (a > b) [a, b] = [b, a];
      if (a > t0) { t0 = a; axis = i; }
      t1 = Math.min(t1, b);
    }
    if (t0 > t1) return null;
    const cell = [0, 1, 2].map((i) => Math.min(hi[i] - 1, Math.max(0, Math.floor(o[i] + d[i] * (t0 + 1e-6)))));
    const step = d.map((v) => (v > 0 ? 1 : -1));
    const tMax = d.map((v, i) => (Math.abs(v) < 1e-9 ? Infinity : (cell[i] + (v > 0 ? 1 : 0) - o[i]) / v));
    const tDelta = d.map((v) => (Math.abs(v) < 1e-9 ? Infinity : Math.abs(1 / v)));
    let t = t0;
    for (;;) {
      const under = cell[1] < 0;
      if (under || this.at(cell[0], cell[1], cell[2])) {
        const n: [number, number, number] = [0, 0, 0];
        n[axis] = -step[axis];
        return { x: cell[0], y: cell[1], z: cell[2], n, px: ox + dx * t, py: (oy + dy * t) * 2, pz: oz + dz * t, dist: t };
      }
      axis = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : tMax[1] < tMax[2] ? 1 : 2;
      t = tMax[axis];
      if (t > maxDist) return null;
      cell[axis] += step[axis];
      tMax[axis] += tDelta[axis];
      if (cell[axis] < 0 ? axis !== 1 : cell[axis] >= hi[axis]) return null;
    }
  }

  /**
   * Find where a piece should snap when a child points at a surface. It never says "no" just because
   * something is in the way: it slides up until the piece fits, or drops down until it holds on.
   */
  settle(piece: Piece, hit: Hit): { x: number; y: number; z: number } | null {
    const [nx, ny, nz] = hit.n;
    const clamp = (v: number, size: number) => Math.min(SIZE - size, Math.max(0, v));
    const x = clamp(nx > 0 ? hit.x + 1 : nx < 0 ? hit.x - piece.w : Math.round(hit.px - piece.w / 2), piece.w);
    const z = clamp(nz > 0 ? hit.z + 1 : nz < 0 ? hit.z - piece.d : Math.round(hit.pz - piece.d / 2), piece.d);
    let y = hit.y + 1;
    if (ny < 0) y = hit.y - piece.h;
    else if (ny === 0) {
      const b = this.brickAt(hit.x, hit.y, hit.z);
      y = b?.y ?? hit.y;
      // Clip-on pieces line up with the middle, the bottom or the top of the piece they are clipped to, whichever is pointed at.
      if (b && piece.items.length === 1 && PART[piece.items[0].p].clip) {
        const room = PART[b.p].h - piece.h, off = (dy: number) => Math.abs(b.y + dy + piece.h / 2 - hit.py);
        y += [Math.round(room / 2), 0, room].reduce((best, dy) => (off(dy) < off(best) - 0.01 ? dy : best));
      }
    }
    y = Math.max(0, y);

    const at = (yy: number) => piece.items.map((b) => ({ ...b, x: b.x + x, y: b.y + yy, z: b.z + z }));
    const fits = (yy: number) => yy >= 0 && at(yy).every((b) => this.fits(b));
    const holds = (yy: number) => at(yy).some((b) => this.connected(b));

    while (!fits(y)) if (++y + piece.h > TOP) return null;
    while (!holds(y) && fits(y - 1)) y--;
    if (piece.items.length > 1) while (fits(y - 1)) y--;
    return holds(y) ? { x, y, z } : null;
  }

  /** Pieces with no path of studs down to the ground. */
  floating(): Set<number> {
    const seen = new Set<number>();
    const queue: Brick[] = [];
    for (const b of this.bricks.values()) if (b.y === 0) { seen.add(b.id); queue.push(b); }
    while (queue.length) {
      const from = queue.pop()!, clip = PART[from.p].clip;
      const reach = (id: number, sideways: boolean) => {
        if (!id || seen.has(id)) return;
        const b = this.bricks.get(id)!;
        if (sideways && !clip && !PART[b.p].clip) return;
        seen.add(id);
        queue.push(b);
      };
      eachCell(from, (x, y, z) => {
        reach(this.at(x, y - 1, z), false);
        reach(this.at(x, y + 1, z), false);
        for (const [i, k] of SIDES) reach(this.at(x + i, y, z + k), true);
      });
    }
    return new Set([...this.bricks.keys()].filter((id) => !seen.has(id)));
  }
}

/** The order for a build movie. What stood there first (the starter town) is ready from the first frame. */
export function splitFilm(bricks: Brick[]): { set: Brick[]; film: Brick[] } {
  const all = [...bricks].sort((a, b) => a.id - b.id);
  const first = all.findIndex((b) => !b.s);
  return first <= 0 ? { set: [], film: all } : { set: all.slice(0, first), film: all.slice(first) };
}
