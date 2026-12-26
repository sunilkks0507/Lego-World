/** Every piece in the toy box. Sizes are in studs (w, d) and half-bricks (h). */
export type Group = 'bricks' | 'plates' | 'roofs' | 'house' | 'home' | 'wheels' | 'vehicles' | 'nature' | 'marble' | 'fun';

export interface Part {
  id: string;
  name: string;
  group: Group;
  w: number;
  d: number;
  h: number;
  /** Which cells of the w × h × d box the piece fills. Everything, if left out. */
  mask?: (x: number, y: number, z: number) => boolean;
  /** How the piece behaves when Nub walks into it or lands on it. */
  feel?: 'pass' | 'bounce' | 'music';
  /** Holds on sideways as well as above and below, like a wheel on the side of a car. */
  clip?: boolean;
  /** The part this one is a size of. Its own id for the size it comes in. */
  base: string;
  /** Not offered in the tray, like a lamp that is switched off. */
  hidden?: boolean;
  /** How it looks in a mirror held across x: its rotation `r` becomes `flip - r`. `twin` is the part to use instead. */
  flip: number;
  twin?: string;
  /** Which side it lies on: 0 is the way it comes, 2 is upside down. See `tipped`. */
  tip: number;
}

const p = (id: string, name: string, group: Group, w: number, d: number, h: number, more: Partial<Part> = {}): Part =>
  ({ id, name, group, w, d, h, base: id, tip: 0, flip: group === 'wheels' || group === 'vehicles' ? 2 : 0, ...more });

export const PARTS: Part[] = [
  // Basic bricks
  p('b11', 'Tiny brick', 'bricks', 1, 1, 2),
  p('b12', '2 brick', 'bricks', 2, 1, 2),
  p('b13', '3 brick', 'bricks', 3, 1, 2),
  p('b14', '4 brick', 'bricks', 4, 1, 2),
  p('b16', 'Long brick', 'bricks', 6, 1, 2),
  p('b22', 'Square brick', 'bricks', 2, 2, 2),
  p('b23', '6 brick', 'bricks', 3, 2, 2),
  p('b24', '8 brick', 'bricks', 4, 2, 2),
  p('b44', 'Giant brick', 'bricks', 4, 4, 2),
  p('corner', 'Corner brick', 'bricks', 2, 2, 2, { flip: 3, mask: (x, _y, z) => x === 0 || z === 0 }),
  p('round', 'Round brick', 'bricks', 1, 1, 2),
  p('pillar', 'Pillar', 'bricks', 1, 1, 6),
  p('drum', 'Big round brick', 'bricks', 2, 2, 2),
  p('quarter', 'Round corner', 'bricks', 2, 2, 2, { flip: 3 }),

  // Flat plates
  p('p11', 'Tiny plate', 'plates', 1, 1, 1),
  p('p12', '2 plate', 'plates', 2, 1, 1),
  p('p14', '4 plate', 'plates', 4, 1, 1),
  p('p16', 'Long plate', 'plates', 6, 1, 1),
  p('p22', 'Square plate', 'plates', 2, 2, 1),
  p('p24', '8 plate', 'plates', 4, 2, 1),
  p('p44', 'Big plate', 'plates', 4, 4, 1),
  p('p66', 'Giant plate', 'plates', 6, 6, 1),
  p('dish', 'Round plate', 'plates', 2, 2, 1),
  p('tile2', 'Smooth tile', 'plates', 2, 2, 1),
  p('tile4', 'Long smooth tile', 'plates', 4, 2, 1),

  // Roofs and curves
  p('slope1', 'Little slope', 'roofs', 1, 2, 2),
  p('slope2', 'Slope', 'roofs', 2, 2, 2),
  p('slope4', 'Long slope', 'roofs', 4, 2, 2),
  p('gentle', 'Gentle slope', 'roofs', 2, 4, 2),
  p('steep', 'Steep slope', 'roofs', 2, 2, 4),
  p('inv', 'Upside-down slope', 'roofs', 2, 2, 2, { mask: (_x, y, z) => y === 1 || z === 0 }),
  p('curve2', 'Curved slope', 'roofs', 2, 2, 2),
  p('curve4', 'Long curved slope', 'roofs', 4, 2, 2),
  p('ridge', 'Roof top', 'roofs', 2, 2, 2),
  p('pyramid', 'Roof point', 'roofs', 2, 2, 2),
  p('cone1', 'Little cone', 'roofs', 1, 1, 2),
  p('cone2', 'Big cone', 'roofs', 2, 2, 4),
  p('dome', 'Dome', 'roofs', 2, 2, 2),

  // Windows, doors and other parts of a home
  p('door', 'Door', 'house', 2, 1, 4, { feel: 'pass' }),
  p('garage', 'Garage door', 'house', 4, 1, 4, { feel: 'pass' }),
  p('window', 'Window', 'house', 2, 1, 2),
  p('tallwin', 'Tall window', 'house', 2, 1, 4),
  p('porthole', 'Round window', 'house', 2, 1, 4),
  p('arch', 'Arch', 'house', 4, 1, 4, { mask: (x, y) => x === 0 || x === 3 || y === 3 }),
  p('stairs', 'Stairs', 'house', 2, 4, 4, { mask: (_x, y, z) => y <= 3 - z }),
  p('fence', 'Fence', 'house', 2, 1, 2),
  p('chimney', 'Chimney', 'house', 1, 1, 2),
  p('lamp', 'Lamp', 'house', 1, 1, 2),
  p('lampoff', 'Lamp', 'house', 1, 1, 2, { hidden: true }),

  // Furniture. The front of each one faces +z.
  p('bed', 'Bed', 'home', 2, 4, 3, { feel: 'bounce' }),
  p('table', 'Table', 'home', 4, 2, 2),
  p('chair', 'Chair', 'home', 1, 1, 3),
  p('sofa', 'Sofa', 'home', 4, 2, 3),
  p('cupboard', 'Cupboard', 'home', 2, 1, 5),
  p('cooker', 'Cooker', 'home', 2, 1, 3),
  p('bath', 'Bath', 'home', 4, 2, 2),
  p('tv', 'Television', 'home', 2, 1, 3),
  p('rug', 'Rug', 'home', 4, 4, 1),

  // Wheels. They roll towards the front of the vehicle parts below.
  p('wheel', 'Wheel', 'wheels', 2, 1, 2, { clip: true }),
  p('wheel1', 'Small wheel', 'wheels', 1, 1, 2, { clip: true }),
  p('wheel3', 'Tractor wheel', 'wheels', 3, 1, 6, { clip: true }),
  p('bikewheel', 'Bike wheel', 'wheels', 3, 1, 6, { clip: true }),
  p('axle', 'Two wheels', 'wheels', 2, 4, 2),
  p('track', 'Digger track', 'wheels', 6, 1, 2, { clip: true }),

  // Vehicle parts. The front of each one points the same way as the wheels roll.
  p('windscreen', 'Windscreen', 'vehicles', 2, 4, 4),
  p('cockpit', 'Cockpit', 'vehicles', 3, 2, 2),
  p('seat', 'Seat', 'vehicles', 2, 2, 4, { mask: (x, y) => y < 2 || x === 0 }),
  p('steer', 'Steering wheel', 'vehicles', 1, 1, 2),
  p('light', 'Headlight', 'vehicles', 1, 1, 2, { clip: true }),
  p('bumper', 'Bumper', 'vehicles', 1, 4, 2, { clip: true }),
  p('siren', 'Siren', 'vehicles', 1, 1, 2),
  p('exhaust', 'Exhaust pipe', 'vehicles', 2, 1, 2, { clip: true }),
  p('nose', 'Nose', 'vehicles', 2, 2, 4, { clip: true }),
  p('wingl', 'Left wing', 'vehicles', 3, 6, 1, { clip: true, twin: 'wingr' }),
  p('wingr', 'Right wing', 'vehicles', 3, 6, 1, { clip: true, twin: 'wingl' }),
  p('tail', 'Tail', 'vehicles', 3, 2, 4),
  p('jet', 'Jet engine', 'vehicles', 3, 1, 2, { clip: true }),
  p('prop', 'Propeller', 'vehicles', 1, 3, 6, { clip: true, feel: 'pass' }),
  p('rotor', 'Helicopter blades', 'vehicles', 7, 7, 1, { mask: (x, _y, z) => x === 3 && z === 3, feel: 'pass' }),
  p('frame', 'Bike frame', 'vehicles', 2, 1, 6, { clip: true }),
  p('saddle', 'Bike seat', 'vehicles', 1, 1, 1),
  p('bars', 'Handlebars', 'vehicles', 1, 3, 2, { feel: 'pass' }),
  p('scoop', 'Digger scoop', 'vehicles', 2, 4, 4, { clip: true }),
  p('sail', 'Sail', 'vehicles', 4, 1, 10, { mask: (x, y) => x === 0 || (y >= 2 && y < 9), feel: 'pass' }),

  // Plants and nature
  p('tree', 'Tree', 'nature', 2, 2, 6),
  p('bigtree', 'Big tree', 'nature', 4, 4, 10, { mask: (x, y, z) => y >= 5 || (x > 0 && x < 3 && z > 0 && z < 3) }),
  p('pine', 'Pine tree', 'nature', 2, 2, 6),
  p('palm', 'Palm tree', 'nature', 2, 2, 8),
  p('bush', 'Bush', 'nature', 2, 2, 2),
  p('hedge', 'Hedge', 'nature', 4, 1, 2),
  p('flower', 'Flower', 'nature', 1, 1, 2, { feel: 'pass' }),
  p('sunflower', 'Tall flower', 'nature', 1, 1, 4, { feel: 'pass' }),
  p('grass', 'Grass', 'nature', 1, 1, 1, { feel: 'pass' }),
  p('mushroom', 'Mushroom', 'nature', 1, 1, 2),
  p('cactus', 'Cactus', 'nature', 2, 1, 4),
  p('pumpkin', 'Pumpkin', 'nature', 2, 2, 2),
  p('log', 'Log', 'nature', 4, 1, 2),
  p('rock', 'Rock', 'nature', 2, 2, 2),

  // Marble run. Marbles roll towards +x.
  p('mstart', 'Marble starter', 'marble', 2, 2, 6, { flip: 2 }),
  p('mslide', 'Marble slide', 'marble', 4, 2, 4, { flip: 2, mask: (x, y) => y < 5 - x }),
  p('mtrack', 'Marble track', 'marble', 4, 2, 2, { flip: 2 }),
  p('mbend', 'Marble bend', 'marble', 2, 2, 2, { flip: 1 }),
  p('mbell', 'Marble bell', 'marble', 2, 2, 4, { flip: 2 }),

  // Faces, friends and surprises
  p('music', 'Music tile', 'fun', 2, 2, 1, { feel: 'music' }),
  p('music4', 'Long music tile', 'fun', 4, 2, 1, { feel: 'music' }),
  p('eye', 'Eye', 'fun', 1, 1, 2),
  p('smile', 'Smile', 'fun', 2, 1, 2),
  p('friend', 'Little friend', 'fun', 1, 1, 3),
  p('pup', 'Puppy', 'fun', 2, 1, 3, { flip: 2 }),
  p('spring', 'Bouncy pad', 'fun', 2, 2, 1, { feel: 'bounce' }),
  p('flag', 'Flag', 'fun', 1, 1, 4, { feel: 'pass' }),
  p('heart', 'Heart', 'fun', 2, 1, 4),
  p('star', 'Star', 'fun', 2, 1, 4),
  p('gift', 'Present', 'fun', 2, 2, 4),
  p('cloud', 'Cloud', 'fun', 4, 2, 3),
];

/** The sizes a piece can be, in studs and half-bricks. `sets` are the steps of Bigger and Smaller. */
export interface Sizes {
  sets: [w: number, h: number][];
  ws: number[];
  hs: number[];
  /** Depth that goes with a width and height. */
  d: (w: number, h: number) => number;
}
const wall = (sets: [number, number][], ws: number[], hs: number[]): Sizes => ({ sets, ws, hs, d: () => 1 });
/** Grows the same amount every way, so it only has Bigger and Smaller. */
const whole = (w: number, d: number, h: number, ...by: number[]): Sizes =>
  ({ sets: [1, ...by].map((k) => [w * k, h * k]), ws: [], hs: [], d: (W) => Math.round((d * W) / w) });
const roof = (w: number, deep = 1): Sizes => ({ sets: [[w, 2], [w * 2, 4], [Math.min(8, w * 3), 6]], ws: [1, 2, 3, 4, 6, 8], hs: [2, 4, 6], d: (_w, h) => h * deep });

const SIZES: Record<string, Sizes> = {
  door: wall([[2, 4], [3, 6], [4, 8]], [2, 3, 4], [4, 6, 8]),
  garage: wall([[4, 4], [6, 6], [8, 8]], [4, 6, 8], [4, 6, 8]),
  window: wall([[2, 2], [4, 4], [6, 6]], [2, 3, 4, 6], [2, 4, 6]),
  tallwin: wall([[2, 4], [3, 6], [4, 8]], [2, 3, 4], [4, 6, 8]),
  porthole: { ...wall([[2, 4], [3, 6], [4, 8]], [], []) },
  arch: wall([[4, 4], [6, 6], [8, 8]], [4, 6, 8], [4, 6, 8]),
  fence: wall([[2, 2], [4, 3], [6, 4]], [2, 4, 6], [2, 3, 4]),
  stairs: { sets: [[2, 4], [3, 6], [4, 8]], ws: [2, 3, 4], hs: [4, 6, 8], d: (_w, h) => h },
  chimney: { sets: [[1, 2], [2, 4]], ws: [1, 2], hs: [2, 4, 6], d: (w) => w },
  pillar: { sets: [[1, 6], [2, 12]], ws: [1, 2], hs: [6, 8, 10, 12], d: (w) => w },
  slope1: roof(1), slope2: roof(2), slope4: roof(4), curve2: roof(2), curve4: roof(4), ridge: roof(2),
  gentle: { sets: [[2, 2], [4, 4]], ws: [1, 2, 3, 4, 6, 8], hs: [2, 4], d: (_w, h) => h * 2 },
  steep: { sets: [[2, 4], [4, 8]], ws: [1, 2, 3, 4, 6, 8], hs: [4, 8], d: (_w, h) => h / 2 },
  inv: { sets: [[2, 2], [4, 4]], ws: [1, 2, 3, 4, 6, 8], hs: [2, 4], d: (_w, h) => h },
  pyramid: whole(2, 2, 2, 2, 3), dome: whole(2, 2, 2, 2, 3), cone2: whole(2, 2, 4, 1.5, 2),
  tree: whole(2, 2, 6, 1.5, 2), pine: whole(2, 2, 6, 1.5, 2), palm: whole(2, 2, 8, 1.5, 2), bush: whole(2, 2, 2, 2), rock: whole(2, 2, 2, 2, 3),
  mushroom: whole(1, 1, 2, 2, 3), cactus: whole(2, 1, 4, 2), pumpkin: whole(2, 2, 2, 2),
  heart: whole(2, 1, 4, 2), star: whole(2, 1, 4, 2), gift: whole(2, 2, 4, 1.5, 2), cloud: whole(4, 2, 3, 2),
};

export const PART = Object.fromEntries(PARTS.map((x) => [x.id, x])) as Record<string, Part>;

const sizedId = (base: string, w: number, d: number, h: number) => {
  const b = PART[base];
  return b.w === w && b.d === d && b.h === h ? base : `${base}~${w}x${d}x${h}`;
};
/** The shape a bigger piece fills, for the ones that are not solid boxes. */
const sizedMask = (base: string, w: number, d: number, h: number): Part['mask'] => {
  // An arch keeps thin legs, however wide it is.
  if (base === 'arch') return (x, y) => x === 0 || x === w - 1 || y >= h - 1;
  if (base === 'stairs') return (_x, y, z) => y <= h - 1 - z;
  if (base === 'inv') return (_x, y, z) => z <= Math.floor((y * d) / h);
  return undefined;
};
// Every size is a piece of its own, so placing, saving, driving and challenges need no special cases.
for (const [base, s] of Object.entries(SIZES)) {
  const b = PART[base];
  const all = [...s.sets, ...s.ws.flatMap((w) => s.hs.map((h): [number, number] => [w, h]))];
  for (const [w, h] of all) {
    const d = s.d(w, h), id = sizedId(base, w, d, h);
    PART[id] ??= { ...b, id, w, d, h, base, mask: sizedMask(base, w, d, h) };
  }
}

/**
 * A piece can lie on any of its six sides: 1 leans forward (its top faces +z), 2 is upside down, 3 leans back,
 * 4 and 5 lie on the left and right side. Turning comes on top of that, which makes 24 ways to place a piece.
 */
export const TIPS = 6;
export const flat = (id: string): string => id.split('^')[0];
export const tipped = (id: string, tip: number): string => (tip % TIPS ? `${flat(id)}^${tip % TIPS}` : flat(id));

/** The same piece lying on another side. A stud is as wide as two half-bricks are high, so thin pieces leave a little gap on top. */
function lay(b: Part, tip: number): Part {
  const thick = Math.ceil(b.h / 2), side = tip > 3;
  const w = side ? thick : b.w, d = side || tip === 2 ? b.d : thick, h = tip === 2 ? b.h : (side ? b.w : b.d) * 2;
  /** Is any part of the piece in this cell, when it stands the normal way? */
  const has = (x: number, z: number, k: number) => [2 * k, 2 * k + 1].some((y) => y < b.h && b.mask!(x, y, z));
  const mask: Part['mask'] = b.mask && ((x, y, z) => {
    const up = y >> 1;
    switch (tip) {
      case 1: return has(x, b.d - 1 - up, z);
      case 2: return b.mask!(x, b.h - 1 - y, b.d - 1 - z);
      case 3: return has(x, up, d - 1 - z);
      case 4: return has(up, z, w - 1 - x);
      default: return has(b.w - 1 - up, z, x);
    }
  });
  // Nobody walks through a door that lies down, or bounces on the underside of a bed.
  const feel = b.feel === 'pass' && b.group !== 'house' ? b.feel : undefined;
  return { ...b, id: tipped(b.id, tip), w, d, h, mask, feel, tip, clip: true };
}
for (const b of Object.values(PART)) for (let tip = 1; tip < TIPS; tip++) PART[tipped(b.id, tip)] = lay(b, tip);

export type Resize = 'bigger' | 'smaller' | 'wider' | 'taller';
/** The piece one step bigger, smaller, wider or taller. Null when there is none. Wider and taller start again after the last one. */
export function resize(id: string, how: Resize): string | null {
  const p = PART[flat(id)], s = p && SIZES[p.base];
  if (!s) return null;
  const to = (w: number, h: number) => { const next = tipped(sizedId(p.base, w, s.d(w, h), h), PART[id].tip); return next === id ? null : next; };
  if (how === 'wider' || how === 'taller') {
    const list = how === 'wider' ? s.ws : s.hs, now = how === 'wider' ? p.w : p.h;
    if (list.length < 2) return null;
    const next = list.find((v) => v > now) ?? list[0];
    return how === 'wider' ? to(next, p.h) : to(p.w, next);
  }
  const area = (w: number, h: number) => w * h;
  const next = how === 'bigger' ? s.sets.find(([w, h]) => area(w, h) > area(p.w, p.h) && w >= p.w && h >= p.h)
    : [...s.sets].reverse().find(([w, h]) => area(w, h) < area(p.w, p.h) && w <= p.w && h <= p.h);
  return next ? to(...next) : null;
}
export const canResize = (id: string): boolean => !!SIZES[PART[id]?.base];

export const COLORS: { name: string; hex: string }[] = [
  { name: 'Tomato', hex: '#f0413a' },
  { name: 'Tangerine', hex: '#ff8a1e' },
  { name: 'Sunflower', hex: '#ffcb1f' },
  { name: 'Lime', hex: '#a4d936' },
  { name: 'Leaf', hex: '#2fa84f' },
  { name: 'Teal', hex: '#12b3a6' },
  { name: 'Sky', hex: '#4fb4f5' },
  { name: 'Navy', hex: '#2b55c9' },
  { name: 'Violet', hex: '#8a55e0' },
  { name: 'Pink', hex: '#ff7eb6' },
  { name: 'White', hex: '#fbfaf6' },
  { name: 'Grey', hex: '#9aa3b2' },
  { name: 'Brown', hex: '#9a5f38' },
  { name: 'Black', hex: '#33333d' },
];
export const C = {
  tomato: 0, tangerine: 1, sunflower: 2, lime: 3, leaf: 4, teal: 5, sky: 6,
  navy: 7, violet: 8, pink: 9, white: 10, grey: 11, brown: 12, black: 13,
} as const;

/** The note each colour plays on a music tile, in steps above middle C: do, re, mi and on up the scale. */
export const noteOf = (color: number): number => [0, 2, 4, 5, 7, 9, 11][color % 7] + 12 * Math.floor(color / 7);
