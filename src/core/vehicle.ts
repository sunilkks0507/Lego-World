import { PART } from './parts';
import { SIDES, eachCell, footprint, type Brick, type World } from './grid';

export type Kind = 'car' | 'plane' | 'boat';
export interface Vehicle {
  kind: Kind;
  bricks: Brick[];
  /** Quarter turns that point the front the way it was built: 0 is +x. */
  front: number;
  /** Bounding box in studs and half-bricks. */
  x: number; y: number; z: number; w: number; h: number; d: number;
}

const FLIES = new Set(['wingl', 'wingr', 'prop', 'rotor', 'jet']);
const isWheel = (b: Brick) => PART[b.p].group === 'wheels';
const isFence = (b: Brick) => (PART[b.p].base) === 'fence';
/** A build can be driven once it has one of these. A steering wheel makes anything go. */
export const drives = (b: Brick) => isWheel(b) || FLIES.has(b.p) || b.p === 'sail' || b.p === 'steer';

const MAX_PIECES = 500, MAX_SIZE = 22;

/** Everything that belongs to the same build as `start`, or null if it is too big to drive. */
export function vehicleFrom(world: World, start: Brick): Vehicle | null {
  // Children often lay bricks side by side without joining them. In a boat's hull all of those count.
  // On wheels only twins count, so that a car parked against a house does not take the house along.
  const joined = collect(world, start, false);
  const list = joined && !joined.some(isWheel) ? collect(world, start, true) ?? joined : joined;
  if (!list) return null;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = 0, y1 = 0, z1 = 0;
  for (const b of list) {
    const [w, d] = footprint(PART[b.p], b.r);
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); z0 = Math.min(z0, b.z);
    x1 = Math.max(x1, b.x + w); y1 = Math.max(y1, b.y + PART[b.p].h); z1 = Math.max(z1, b.z + d);
  }
  if (x1 - x0 > MAX_SIZE || z1 - z0 > MAX_SIZE) return null;
  const kind: Kind = list.some((b) => FLIES.has(b.p)) ? 'plane' : list.some(isWheel) ? 'car' : 'boat';
  // Seats, lights and wings say which way is forward. Wheels alone only say which way it rolls.
  const votes = [0, 0, 0, 0];
  for (const b of list) votes[b.r] += PART[b.p].tip ? 0 : PART[b.p].group === 'vehicles' ? 10 : isWheel(b) ? 1 : 0;
  return { kind, bricks: list, front: votes.indexOf(Math.max(...votes)), x: x0, y: y0, z: z0, w: x1 - x0, h: y1 - y0, d: z1 - z0 };
}

/** The whole build a piece belongs to, for keeping a copy of it. Null if it is too big. */
export const buildAt = (world: World, start: Brick): Brick[] | null => collect(world, start, true);

/** Follow studs and clips from piece to piece. `loose` also follows any bricks side by side at one height. */
function collect(world: World, start: Brick, loose: boolean): Brick[] | null {
  const seen = new Set([start.id]), list = [start];
  for (let i = 0; i < list.length; i++) {
    const from = list[i];
    const up = new Set<number>(), down = new Set<number>(), beside = new Set<number>();
    eachCell(from, (x, y, z) => {
      up.add(world.at(x, y + 1, z));
      down.add(world.at(x, y - 1, z));
      for (const [dx, dz] of SIDES) beside.add(world.at(x + dx, y, z + dz));
    });
    const join = (ids: Set<number>, ok: (b: Brick) => boolean) => {
      for (const id of ids) {
        if (!id || seen.has(id)) continue;
        const b = world.bricks.get(id)!;
        if (ok(b)) { seen.add(id); list.push(b); }
      }
    };
    // Wheels rest on roads and floors without being joined to them.
    join(up, (b) => !isWheel(b));
    if (!isWheel(from)) join(down, () => true);
    // A car on a bridge often touches the railing. That does not make the bridge part of the car.
    const railing = (b: Brick) => !loose && isFence(from) !== isFence(b);
    join(beside, (b) => !railing(b) && (clipped(world, from) || clipped(world, b) || alongside(b, from, loose)));
    if (list.length > MAX_PIECES) return null;
  }
  return list;
}

function alongside(a: Brick, b: Brick, loose: boolean): boolean {
  return a.y === b.y && PART[a.p].h > 1 && PART[b.p].h > 1 && !isWheel(a) && !isWheel(b) && (loose || (a.p === b.p && a.c === b.c && a.r === b.r));
}

/** True for a clip-on piece that is held by its side, rather than by the studs of an ordinary piece. */
function clipped(world: World, b: Brick): boolean {
  if (!PART[b.p].clip) return false;
  if (isWheel(b)) return true;
  const stud = (id: number) => id > 0 && id !== b.id && !PART[world.bricks.get(id)!.p].clip;
  return eachCell(b, (x, y, z) => !stud(world.at(x, y + 1, z)) && !stud(world.at(x, y - 1, z)));
}
