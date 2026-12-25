import { C, PART } from './parts';
import { groupPiece, type Loose } from './grid';

/** Original Snapton models. Every one can be built from the ground up, layer by layer. */
export interface Model {
  id: string;
  name: string;
  /** 1 to 3, shown as studs on the card. */
  level: number;
  cheer: string;
  bricks: Loose[];
}

type Row = [p: string, x: number, y: number, z: number, r: number, c: number];
const make = (rows: Row[]): Loose[] =>
  rows
    .map(([p, x, y, z, r, c]) => ({ p, x, y, z, r, c }))
    .sort((a, b) => a.y - b.y);

const cake: Row[] = [
  ['p44', 0, 0, 0, 0, C.white],
  ['b24', 0, 1, 0, 0, C.pink], ['b24', 0, 1, 2, 0, C.pink],
  ['p44', 0, 3, 0, 0, C.white],
  ['drum', 1, 4, 1, 0, C.violet],
  ['round', 0, 4, 0, 0, C.sunflower], ['round', 3, 4, 0, 0, C.teal],
  ['round', 0, 4, 3, 0, C.teal], ['round', 3, 4, 3, 0, C.sunflower],
  ['lamp', 1, 6, 1, 0, C.tomato], ['lamp', 2, 6, 2, 0, C.tomato],
];

const duck: Row[] = [
  ['p24', 0, 0, 0, 0, C.tangerine],
  ['b24', 0, 1, 0, 0, C.sunflower],
  ['b24', 0, 3, 0, 0, C.sunflower],
  ['slope2', 0, 5, 0, 1, C.sunflower],
  ['b22', 3, 5, 0, 0, C.sunflower],
  ['p12', 3, 7, 0, 1, C.sunflower], ['p22', 4, 7, 0, 0, C.tangerine],
  ['eye', 3, 8, 1, 0, C.sunflower], ['eye', 3, 8, 0, 2, C.sunflower], ['b12', 4, 8, 0, 1, C.sunflower],
  ['p22', 3, 10, 0, 0, C.sunflower],
];

const cat: Row[] = [
  ['b24', 0, 0, 0, 0, C.tangerine], ['p12', 0, 0, 2, 0, C.white], ['p12', 2, 0, 2, 0, C.white],
  ['round', 4, 0, 0, 0, C.tangerine],
  ['b24', 0, 2, 0, 0, C.white],
  ['round', 4, 2, 0, 0, C.tangerine],
  ['b24', 0, 4, 0, 0, C.tangerine],
  ['cone1', 4, 4, 0, 0, C.white],
  ['b14', 0, 6, 0, 0, C.tangerine],
  ['b11', 0, 6, 1, 0, C.tangerine], ['eye', 1, 6, 1, 0, C.tangerine], ['eye', 2, 6, 1, 0, C.tangerine], ['b11', 3, 6, 1, 0, C.tangerine],
  ['p24', 0, 8, 0, 0, C.tangerine],
  ['cone1', 0, 9, 0, 0, C.pink], ['cone1', 3, 9, 0, 0, C.pink],
];

const boat: Row[] = [
  ['b22', 0, 0, 1, 0, C.tomato],
  ['b24', 2, 0, 0, 0, C.tomato], ['b24', 2, 0, 2, 0, C.tomato],
  ['slope2', 6, 0, 0, 1, C.tomato], ['slope2', 6, 0, 2, 1, C.tomato],
  ['p22', 0, 2, 1, 0, C.brown], ['p44', 2, 2, 0, 0, C.brown],
  ['round', 2, 3, 2, 0, C.brown], ['b13', 3, 3, 2, 0, C.white], ['b12', 0, 3, 2, 0, C.sky], ['steer', 5, 3, 1, 0, C.sunflower],
  ['round', 2, 5, 2, 0, C.brown], ['b12', 3, 5, 2, 0, C.white], ['b11', 1, 5, 2, 0, C.sky],
  ['round', 2, 7, 2, 0, C.brown], ['b12', 3, 7, 2, 0, C.white],
  ['round', 2, 9, 2, 0, C.brown], ['b11', 3, 9, 2, 0, C.white],
  ['flag', 2, 11, 2, 0, C.sunflower],
];

const rocket: Row[] = [
  ['p44', 1, 0, 1, 0, C.grey],
  ['drum', 2, 1, 2, 0, C.black],
  ['slope1', 2, 1, 4, 0, C.tomato], ['slope1', 3, 1, 0, 2, C.tomato],
  ['slope1', 4, 1, 2, 1, C.tomato], ['slope1', 0, 1, 3, 3, C.tomato],
  ['b22', 2, 3, 2, 0, C.white],
  ['window', 2, 5, 3, 0, C.white], ['b12', 2, 5, 2, 0, C.white],
  ['b22', 2, 7, 2, 0, C.white],
  ['drum', 2, 9, 2, 0, C.navy],
  ['cone2', 2, 11, 2, 0, C.tomato],
];

const robot: Row[] = [
  ['b12', 1, 0, 1, 1, C.black], ['b12', 4, 0, 1, 1, C.black],
  ['round', 1, 2, 1, 0, C.grey], ['round', 4, 2, 1, 0, C.grey],
  ['p24', 1, 4, 1, 0, C.violet],
  ['b24', 1, 5, 1, 0, C.teal],
  ['b14', 1, 7, 1, 0, C.teal], ['b11', 1, 7, 2, 0, C.teal], ['lamp', 2, 7, 2, 0, C.pink], ['lamp', 3, 7, 2, 0, C.sunflower], ['b11', 4, 7, 2, 0, C.teal],
  ['b23', 0, 9, 1, 0, C.violet], ['b23', 3, 9, 1, 0, C.violet],
  ['p22', 2, 11, 1, 0, C.grey],
  ['round', 0, 11, 1, 0, C.grey], ['round', 5, 11, 1, 0, C.grey],
  ['b24', 1, 12, 1, 0, C.teal],
  ['b11', 0, 13, 1, 0, C.pink], ['b11', 5, 13, 1, 0, C.pink],
  ['b14', 1, 14, 1, 0, C.teal], ['b11', 1, 14, 2, 0, C.teal], ['eye', 2, 14, 2, 0, C.teal], ['eye', 3, 14, 2, 0, C.teal], ['b11', 4, 14, 2, 0, C.teal],
  ['p24', 1, 16, 1, 0, C.violet],
  ['round', 1, 17, 1, 0, C.grey], ['lamp', 1, 19, 1, 0, C.tomato],
];

const truck: Row[] = [
  ['wheel', 1, 0, 0, 0, C.sunflower], ['wheel', 1, 0, 3, 0, C.sunflower],
  ['wheel', 5, 0, 0, 0, C.sunflower], ['wheel', 5, 0, 3, 0, C.sunflower],
  ['p44', 0, 2, 0, 0, C.grey], ['p44', 4, 2, 0, 0, C.grey],
  ['b24', 5, 3, 0, 1, C.teal], ['lamp', 7, 3, 0, 0, C.white], ['lamp', 7, 3, 3, 0, C.white], ['b12', 7, 3, 1, 1, C.teal],
  ['b14', 0, 3, 0, 1, C.tangerine], ['b14', 1, 3, 0, 0, C.tangerine], ['b14', 1, 3, 3, 0, C.tangerine],
  ['bush', 1, 3, 1, 0, C.pink], ['bush', 3, 3, 1, 0, C.lime],
  ['window', 6, 5, 0, 1, C.teal], ['window', 6, 5, 2, 1, C.teal], ['b14', 5, 5, 0, 1, C.teal],
  ['p24', 5, 7, 0, 1, C.white],
];

const lighthouse: Row[] = [
  ['p44', 0, 0, 0, 0, C.grey],
  ['b24', 0, 1, 0, 0, C.grey], ['b12', 0, 1, 2, 1, C.grey], ['door', 1, 1, 3, 0, C.navy], ['b12', 3, 1, 2, 1, C.grey],
  ['b24', 0, 3, 0, 0, C.grey], ['b12', 0, 3, 2, 1, C.grey], ['b12', 3, 3, 2, 1, C.grey],
  ['p44', 0, 5, 0, 0, C.white],
  ['drum', 1, 6, 1, 0, C.tomato], ['drum', 1, 8, 1, 0, C.white],
  ['drum', 1, 10, 1, 0, C.tomato], ['drum', 1, 12, 1, 0, C.white],
  ['p44', 0, 14, 0, 0, C.navy],
  ['lamp', 1, 15, 1, 0, C.sunflower], ['lamp', 2, 15, 1, 0, C.sunflower],
  ['lamp', 1, 15, 2, 0, C.sunflower], ['lamp', 2, 15, 2, 0, C.sunflower],
  ['cone2', 1, 17, 1, 0, C.tomato],
];

const dino: Row[] = [
  ['b22', 2, 0, 0, 0, C.leaf], ['b22', 5, 0, 0, 0, C.leaf],
  ['b24', 2, 2, 0, 0, C.lime], ['p22', 6, 2, 0, 0, C.lime],
  ['b24', 0, 4, 0, 0, C.lime], ['b24', 4, 4, 0, 0, C.lime],
  ['cone1', 0, 6, 0, 0, C.tangerine], ['cone1', 2, 6, 1, 0, C.tangerine], ['cone1', 4, 6, 0, 0, C.tangerine],
  ['b22', 6, 6, 0, 0, C.lime],
  ['b22', 6, 8, 0, 0, C.lime],
  ['b24', 6, 10, 0, 0, C.lime],
  ['eye', 7, 12, 1, 0, C.lime], ['eye', 7, 12, 0, 2, C.lime], ['b12', 6, 12, 0, 1, C.lime], ['slope2', 8, 12, 0, 1, C.lime],
  ['p22', 6, 14, 0, 0, C.leaf],
];

const cottage: Row[] = [
  ['p44', 0, 0, 0, 0, C.lime], ['p44', 4, 0, 0, 0, C.lime], ['p24', 0, 0, 4, 0, C.lime], ['p24', 4, 0, 4, 0, C.lime],
  ['b13', 1, 1, 0, 0, C.white], ['b13', 4, 1, 0, 0, C.white],
  ['b12', 1, 1, 1, 1, C.white], ['b12', 6, 1, 1, 1, C.white],
  ['b12', 1, 1, 3, 0, C.white], ['door', 3, 1, 3, 0, C.teal], ['b12', 5, 1, 3, 0, C.white],
  ['flower', 1, 1, 5, 0, C.pink], ['flower', 2, 1, 5, 0, C.sunflower], ['flower', 6, 1, 5, 0, C.violet],
  ['b13', 1, 3, 0, 0, C.white], ['b13', 4, 3, 0, 0, C.white],
  ['b12', 1, 3, 1, 1, C.white], ['b12', 6, 3, 1, 1, C.white],
  ['window', 1, 3, 3, 0, C.sunflower], ['window', 5, 3, 3, 0, C.sunflower],
  ['slope4', 1, 5, 0, 2, C.tomato], ['slope2', 5, 5, 0, 2, C.tomato],
  ['slope4', 1, 5, 2, 0, C.tomato], ['slope2', 5, 5, 2, 0, C.tomato],
  ['round', 5, 7, 1, 0, C.brown],
];

const bike: Row[] = [
  ['bikewheel', 0, 0, 1, 0, C.black], ['bikewheel', 5, 0, 1, 0, C.black],
  ['frame', 3, 0, 1, 0, C.tomato],
  ['saddle', 3, 6, 1, 0, C.brown], ['bars', 5, 6, 0, 0, C.tomato],
  ['friend', 3, 7, 1, 1, C.sky],
];

const car: Row[] = [
  ['axle', 1, 0, 0, 0, C.sunflower], ['axle', 5, 0, 0, 0, C.sunflower],
  ['p44', 0, 2, 0, 0, C.black], ['p44', 4, 2, 0, 0, C.black], ['bumper', 8, 2, 0, 0, C.grey],
  ['b24', 0, 3, 0, 1, C.tomato], ['seat', 2, 3, 0, 0, C.brown], ['seat', 2, 3, 2, 0, C.brown],
  ['windscreen', 4, 3, 0, 0, C.tomato], ['b24', 6, 3, 0, 1, C.tomato],
  ['light', 8, 4, 0, 0, C.white], ['light', 8, 4, 3, 0, C.white],
  ['slope4', 0, 5, 0, 3, C.tomato],
  ['p44', 1, 7, 0, 0, C.white],
];

const plane: Row[] = [
  ['wheel1', 2, 0, 6, 0, C.grey], ['wheel1', 2, 0, 7, 0, C.grey], ['wheel1', 7, 0, 6, 0, C.grey], ['wheel1', 7, 0, 7, 0, C.grey],
  ['b24', 0, 2, 6, 0, C.white], ['b24', 4, 2, 6, 0, C.white], ['nose', 8, 2, 6, 0, C.sky],
  ['wingl', 4, 3, 8, 0, C.sky], ['wingr', 4, 3, 0, 0, C.sky],
  ['b24', 0, 4, 6, 0, C.white], ['b12', 4, 4, 6, 1, C.white], ['cockpit', 5, 4, 6, 0, C.white],
  ['jet', 4, 4, 11, 0, C.tangerine], ['jet', 4, 4, 2, 0, C.tangerine],
  ['p16', 0, 6, 4, 1, C.sky], ['tail', 1, 6, 6, 0, C.tangerine],
];

const forest: Row[] = [
  ['p66', 0, 0, 0, 0, C.leaf], ['p66', 6, 0, 0, 0, C.leaf],
  ['bigtree', 0, 1, 0, 0, C.lime], ['pine', 5, 1, 0, 0, C.teal], ['tree', 8, 1, 1, 0, C.tangerine], ['pine', 10, 1, 3, 0, C.teal],
  ['log', 4, 1, 4, 0, C.brown], ['mushroom', 1, 1, 4, 0, C.tomato], ['mushroom', 2, 1, 5, 0, C.tomato],
  ['grass', 4, 1, 3, 0, C.lime], ['grass', 8, 1, 5, 0, C.lime], ['flower', 10, 1, 5, 0, C.pink], ['rock', 8, 1, 3, 0, C.grey],
  ['pup', 5, 3, 4, 0, C.tangerine],
];

function tower(): Row[] {
  const rows: Row[] = [];
  const wall = C.violet, trim = C.sunflower;
  for (const y of [0, 2, 4, 6]) {
    const c = y === 4 ? C.pink : wall;
    // Front, with a door in the first two layers and a window above it.
    rows.push(['b12', 0, y, 5, 0, c], ['b12', 4, y, 5, 0, c]);
    if (y === 0) rows.push(['door', 2, 0, 5, 0, C.brown]);
    if (y === 4) rows.push(['window', 2, 4, 5, 0, trim]);
    if (y === 6) rows.push(['b12', 2, 6, 5, 0, c]);
    // Back, then the sides.
    rows.push(['b13', 0, y, 0, 0, c], ['b13', 3, y, 0, 0, c], ['b14', 0, y, 1, 1, c], ['b14', 5, y, 1, 1, c]);
  }
  for (const [x, z] of [[0, 0], [5, 0], [0, 5], [5, 5]]) {
    rows.push(['round', x, 8, z, 0, trim], ['cone1', x, 10, z, 0, C.teal]);
  }
  for (const [x, z] of [[2, 0], [3, 5], [0, 2], [5, 3]]) rows.push(['b11', x, 8, z, 0, trim]);
  rows.push(['flag', 2, 8, 5, 0, C.tomato]);
  return rows;
}

const model = (id: string, name: string, level: number, cheer: string, rows: Row[]): Model =>
  ({ id, name, level, cheer, bricks: make(rows) });

export const MODELS: Model[] = [
  model('cake', 'Party cake', 1, 'Yum! Happy birthday!', cake),
  model('duck', 'Duck', 1, 'Quack quack! Well done!', duck),
  model('cat', 'Cat', 1, 'Meow! What a lovely cat!', cat),
  model('rocket', 'Rocket', 1, 'Three, two, one, blast off!', rocket),
  model('bike', 'Bike', 1, 'Ring ring! Off we go!', bike),
  model('boat', 'Sailing boat', 2, 'Ahoy, captain!', boat),
  model('truck', 'Flower truck', 2, 'Beep beep! Flowers for everyone!', truck),
  model('dino', 'Dinosaur', 2, 'Roar! A friendly dinosaur!', dino),
  model('car', 'Car', 2, 'Vroom vroom! Hop in!', car),
  model('forest', 'Forest', 2, 'Shh, can you hear the leaves?', forest),
  model('cottage', 'Cottage', 3, 'Home sweet home!', cottage),
  model('lighthouse', 'Lighthouse', 3, 'Shine bright, lighthouse!', lighthouse),
  model('robot', 'Robot', 3, 'Beep boop! Hello, builder!', robot),
  model('plane', 'Airplane', 3, 'Up, up and away!', plane),
  model('tower', 'Castle tower', 3, 'Three cheers for the royal builder!', tower()),
];
export const MODEL = Object.fromEntries(MODELS.map((m) => [m.id, m])) as Record<string, Model>;

/** True when a build has the same pieces, in the same colours and places, whichever way round it stands. */
export function sameBuild(a: Loose[], b: Loose[]): boolean {
  if (!a.length || a.length !== b.length) return false;
  const list = (items: Loose[], r: number) => groupPiece(items, r).items.map((i) => `${i.p},${i.x},${i.y},${i.z},${i.c}`).sort().join(';');
  const want = list(b, 0);
  return [0, 1, 2, 3].some((r) => list(a, r) === want);
}

/** Split a model into short steps, one layer at a time, so there is never too much to look at. */
export function stepsOf(m: Model, max = 6): Loose[][] {
  const steps: Loose[][] = [];
  for (const b of m.bricks) {
    const last = steps[steps.length - 1];
    if (!last || last[0].y !== b.y || last.length >= max) steps.push([b]);
    else last.push(b);
  }
  return steps;
}

/** The little town a new builder starts with. */
export function starterTown(): Loose[] {
  const out: Loose[] = [];
  const put = (id: string, x: number, z: number, y = 0) => {
    for (const b of MODEL[id].bricks) out.push({ ...b, x: b.x + x, y: b.y + y, z: b.z + z, s: 1 });
  };
  const one = (p: string, x: number, z: number, c: number, r = 0, y = 0) => out.push({ p, x, y, z, r, c, s: 1 });
  put('cottage', 13, 10);
  put('lighthouse', 38, 6);
  put('truck', 24, 19);
  // A pond with a duck.
  for (const [x, z] of [[8, 24], [12, 24], [8, 28], [12, 28]]) one('p44', x, z, C.sky);
  put('duck', 10, 26, 1);
  // A path from the cottage door, past the truck.
  for (const [x, z] of [[16, 16], [16, 18]]) one('p22', x, z, C.sunflower);
  for (const x of [18, 20, 22]) one('p22', x, 18, C.sunflower);
  for (const [x, z] of [[9, 12], [22, 9], [33, 9], [5, 20]]) one('tree', x, z, C.leaf);
  for (const [x, z] of [[6, 9], [25, 6], [35, 13], [41, 21], [3, 33]]) one('pine', x, z, C.teal);
  for (const [x, z, c] of [[21, 14, C.pink], [33, 15, C.lime], [18, 27, C.lime]]) one('bush', x, z, c);
  for (const [x, z, c] of [[19, 24, C.pink], [21, 25, C.sunflower], [6, 26, C.violet], [30, 13, C.tomato], [15, 34, C.pink]]) one('flower', x, z, c);
  one('spring', 33, 21, C.pink);
  one('rock', 40, 13, C.grey);
  for (const x of [12, 14]) one('fence', x, 16, C.white);
  one('lamp', 18, 16, C.sunflower);
  return out.filter((b) => PART[b.p]);
}
