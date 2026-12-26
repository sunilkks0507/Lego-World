import { expect, it } from 'vitest';
import { World, singlePiece, type Loose } from '../src/core/grid';
import { MODELS } from '../src/core/models';
import { COLORS, PART, PARTS, resize, type Resize } from '../src/core/parts';

/** Every piece a child can get: the ones in the tray, and every size the four size buttons lead to. */
const inTray = (() => {
  const got = new Set(PARTS.filter((p) => !p.hidden).map((p) => p.id)), next = [...got];
  while (next.length) {
    const id = next.pop()!;
    for (const how of ['bigger', 'smaller', 'wider', 'taller'] as Resize[]) {
      const to = resize(id, how);
      if (to && !got.has(to)) { got.add(to); next.push(to); }
    }
  }
  return got;
})();

const YAWS = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2 + 0.1), PITCHES = [0.95, 0.6, 1.3, 0.3];

/** Whether pointing somewhere on the screen, from some side, snaps this piece exactly where it belongs. */
function reachable(w: World, b: Loose): boolean {
  const part = PART[b.p], piece = singlePiece(b.p, b.r, b.c), { w: W, d: D } = piece;
  const spots: [number, number, number][] = [];
  for (const y of [b.y / 2 + 0.01, b.y / 2 + part.h / 4, (b.y + part.h) / 2 - 0.01])
    for (const [fx, fz] of [[0.5, 0.5], [0.3, 0.3], [0.7, 0.7], [0.3, 0.7], [0.7, 0.3], [0.02, 0.5], [0.98, 0.5], [0.5, 0.02], [0.5, 0.98]]) spots.push([b.x + W * fx, y, b.z + D * fz]);
  for (const pitch of PITCHES) for (const yaw of YAWS) for (const [x, y, z] of spots) {
    const dx = Math.sin(yaw) * Math.cos(pitch), dy = Math.sin(pitch), dz = Math.cos(yaw) * Math.cos(pitch);
    const hit = w.cast(x + dx * 60, y + dy * 60, z + dz * 60, -dx, -dy, -dz);
    const at = hit && w.settle(piece, hit);
    if (at && at.x === b.x && at.y === b.y && at.z === b.z) return true;
  }
  return false;
}

it.each(MODELS.map((m) => [m.id, m] as const))('%s can be built by hand with the pieces in the tray', (_id, m) => {
  for (const b of m.bricks) {
    expect(inTray.has(b.p), `${b.p} is in the tray`).toBe(true);
    expect(COLORS[b.c], `colour ${b.c}`).toBeTruthy();
    expect([0, 1, 2, 3]).toContain(b.r);
  }
  const w = new World();
  let left: Loose[] = m.bricks.map((b) => ({ ...b, x: b.x + 10, z: b.z + 10 }));
  for (let n = -1; n !== left.length;) {
    n = left.length;
    left = left.filter((b) => { if (!reachable(w, b)) return true; w.add(b); return false; });
  }
  expect(left.map((b) => `${b.p} ${b.x - 10},${b.y},${b.z - 10} r${b.r}`), 'cannot be placed').toEqual([]);
});
