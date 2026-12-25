/** Every piece in the toy box. Sizes are in studs (w, d) and half-bricks (h). */
export type Group = 'bricks' | 'plates' | 'roofs' | 'house' | 'nature' | 'fun';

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
  feel?: 'pass' | 'bounce';
}

const p = (id: string, name: string, group: Group, w: number, d: number, h: number, more: Partial<Part> = {}): Part =>
  ({ id, name, group, w, d, h, ...more });

export const PARTS: Part[] = [
  p('b11', 'Tiny brick', 'bricks', 1, 1, 2),
  p('b12', '2 brick', 'bricks', 2, 1, 2),
  p('b13', '3 brick', 'bricks', 3, 1, 2),
  p('b14', '4 brick', 'bricks', 4, 1, 2),
  p('b22', 'Square brick', 'bricks', 2, 2, 2),
  p('b23', '6 brick', 'bricks', 3, 2, 2),
  p('b24', '8 brick', 'bricks', 4, 2, 2),
  p('round', 'Round brick', 'bricks', 1, 1, 2),
  p('drum', 'Big round brick', 'bricks', 2, 2, 2),

  p('p12', '2 plate', 'plates', 2, 1, 1),
  p('p14', '4 plate', 'plates', 4, 1, 1),
  p('p22', 'Square plate', 'plates', 2, 2, 1),
  p('p24', '8 plate', 'plates', 4, 2, 1),
  p('p44', 'Big plate', 'plates', 4, 4, 1),

  p('slope1', 'Little slope', 'roofs', 1, 2, 2),
  p('slope2', 'Slope', 'roofs', 2, 2, 2),
  p('slope4', 'Long slope', 'roofs', 4, 2, 2),
  p('ridge', 'Roof top', 'roofs', 2, 2, 2),
  p('cone1', 'Little cone', 'roofs', 1, 1, 2),
  p('cone2', 'Big cone', 'roofs', 2, 2, 4),
  p('dome', 'Dome', 'roofs', 2, 2, 2),

  p('door', 'Door', 'house', 2, 1, 4, { feel: 'pass' }),
  p('window', 'Window', 'house', 2, 1, 2),
  p('arch', 'Arch', 'house', 4, 1, 4, { mask: (x, y) => x === 0 || x === 3 || y === 3 }),
  p('fence', 'Fence', 'house', 2, 1, 2),
  p('lamp', 'Lamp', 'house', 1, 1, 2),

  p('tree', 'Tree', 'nature', 2, 2, 6),
  p('pine', 'Pine tree', 'nature', 2, 2, 6),
  p('bush', 'Bush', 'nature', 2, 2, 2),
  p('flower', 'Flower', 'nature', 1, 1, 2, { feel: 'pass' }),
  p('rock', 'Rock', 'nature', 2, 2, 2),

  p('eye', 'Eye', 'fun', 1, 1, 2),
  p('wheel', 'Wheel', 'fun', 2, 1, 2),
  p('spring', 'Bouncy pad', 'fun', 2, 2, 1, { feel: 'bounce' }),
  p('flag', 'Flag', 'fun', 1, 1, 4, { feel: 'pass' }),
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
