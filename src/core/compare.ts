import { PART } from './parts';
import { footprint, groupPiece, type Loose } from './grid';

export interface Difference {
  /** How many pieces are just right. */
  right: number;
  /** Pieces that are not in the model, or not in that place or colour. */
  extra: Loose[];
  /** Pieces still to add, in the places where they belong. */
  missing: Loose[];
}
const ROUND = new Set(['round', 'drum', 'dish', 'cone1', 'cone2', 'dome', 'pyramid', 'pillar', 'chimney', 'lamp', 'tile2', 'tile4', 'gift', 'bush', 'pine', 'spring', 'flower', 'grass', 'rug']);
const EVEN = new Set(['window', 'tallwin', 'porthole', 'arch', 'garage', 'fence', 'ridge', 'table', 'log', 'hedge', 'mtrack', 'axle', 'wheel', 'wheel1', 'wheel3', 'bikewheel', 'track', 'heart', 'star']);
const look = (b: Loose) => `${b.p}|${b.c}`;
/** Pieces that look the same whichever way they are turned should not count as wrong. */
const spot = (b: Loose) => {
  const [w] = footprint(PART[b.p], b.r);
  const turn = ROUND.has(PART[b.p].base) || /^[bp]\d\d$/.test(b.p) ? '' : EVEN.has(PART[b.p].base) ? b.r % 2 : b.r;
  return `${b.p}|${b.x}|${b.y}|${b.z}|${w}|${turn}`;
};

/** Lay the model over a build in the way that matches best, and say what is different. */
export function compareBuild(mine: Loose[], model: Loose[]): Difference {
  let best: { right: number; items: Loose[] } | undefined;
  for (const r of [0, 1, 2, 3]) {
    const items = groupPiece(model, r).items;
    // Every pair of pieces that look alike votes for how far the model should be moved.
    const votes = new Map<string, number>();
    const kinds = new Map<string, Loose[]>();
    for (const b of items) { const k = look(b); kinds.set(k, [...(kinds.get(k) ?? []), b]); }
    for (const b of mine) for (const o of kinds.get(look(b)) ?? []) {
      if ((b.r - o.r) & 1 && footprint(PART[b.p], b.r)[0] !== footprint(PART[b.p], o.r)[0]) continue;
      const k = `${b.x - o.x},${b.y - o.y},${b.z - o.z}`;
      votes.set(k, (votes.get(k) ?? 0) + 1);
    }
    const [top] = [...votes].sort((a, b) => b[1] - a[1]);
    if (!top) continue;
    const [dx, dy, dz] = top[0].split(',').map(Number);
    const moved = items.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy, z: b.z + dz }));
    const want = new Set(moved.map((b) => `${spot(b)}|${b.c}`));
    const right = mine.filter((b) => want.has(`${spot(b)}|${b.c}`)).length;
    if (!best || right > best.right) best = { right, items: moved };
  }
  if (!best || !best.right) return { right: 0, extra: [], missing: [] };
  const want = new Set(best.items.map((b) => `${spot(b)}|${b.c}`)), have = new Set(mine.map((b) => `${spot(b)}|${b.c}`));
  return { right: best.right, extra: mine.filter((b) => !want.has(`${spot(b)}|${b.c}`)), missing: best.items.filter((b) => !have.has(`${spot(b)}|${b.c}`)) };
}
