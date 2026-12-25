/** Every piece in the toy box. Sizes are in studs (w, d) and half-bricks (h). */
export type Group = 'bricks' | 'plates' | 'roofs' | 'house' | 'wheels' | 'vehicles' | 'nature' | 'fun';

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
}

const p = (id: string, name: string, group: Group, w: number, d: number, h: number, more: Partial<Part> = {}): Part =>
  ({ id, name, group, w, d, h, ...more });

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
  p('corner', 'Corner brick', 'bricks', 2, 2, 2, { mask: (x, _y, z) => x === 0 || z === 0 }),
  p('round', 'Round brick', 'bricks', 1, 1, 2),
  p('pillar', 'Pillar', 'bricks', 1, 1, 6),
  p('drum', 'Big round brick', 'bricks', 2, 2, 2),
  p('quarter', 'Round corner', 'bricks', 2, 2, 2),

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
  p('wingl', 'Left wing', 'vehicles', 3, 6, 1, { clip: true }),
  p('wingr', 'Right wing', 'vehicles', 3, 6, 1, { clip: true }),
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

  // Faces, friends and surprises
  p('music', 'Music tile', 'fun', 2, 2, 1, { feel: 'music' }),
  p('music4', 'Long music tile', 'fun', 4, 2, 1, { feel: 'music' }),
  p('eye', 'Eye', 'fun', 1, 1, 2),
  p('smile', 'Smile', 'fun', 2, 1, 2),
  p('friend', 'Little friend', 'fun', 1, 1, 3),
  p('pup', 'Puppy', 'fun', 2, 1, 3),
  p('spring', 'Bouncy pad', 'fun', 2, 2, 1, { feel: 'bounce' }),
  p('flag', 'Flag', 'fun', 1, 1, 4, { feel: 'pass' }),
  p('heart', 'Heart', 'fun', 2, 1, 4),
  p('star', 'Star', 'fun', 2, 1, 4),
  p('gift', 'Present', 'fun', 2, 2, 4),
  p('cloud', 'Cloud', 'fun', 4, 2, 3),
];

export const PART = Object.fromEntries(PARTS.map((x) => [x.id, x])) as Record<string, Part>;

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
