import { C } from './parts';
import { Kit } from './kit';

type Row = [p: string, x: number, y: number, z: number, r: number, c: number];

/** The difficult models. Each one is split into named parts, so a long build has rests on the way. */
export function house(): Kit {
  const k = new Kit();
  k.part('The garden floor').fill(0, 0, 0, 16, 14, C.lime);
  k.part('Downstairs')
    .put('door~3x1x6', 3, 1, 8, C.tomato).put('window~4x1x4', 8, 3, 8, C.sunflower)
    .put('window~4x1x4', 1, 3, 3, C.sunflower, 1).put('window~4x1x4', 12, 3, 3, C.sunflower, 1).put('window~4x1x4', 5, 3, 1, C.sunflower)
    .walls(1, 1, 1, 12, 8, 3, C.white)
    .put('sofa', 7, 1, 2, C.violet).put('tv', 8, 1, 7, C.black, 2).put('cooker', 2, 1, 2, C.white).put('cupboard', 4, 1, 2, C.brown).put('table', 7, 1, 4, C.brown).put('chair', 11, 1, 4, C.tomato, 3);
  k.part('Upstairs').fill(1, 7, 1, 12, 8, C.tangerine)
    .put('window~2x1x4', 3, 8, 8, C.sunflower).put('porthole', 6, 8, 8, C.sunflower).put('window~2x1x4', 9, 8, 8, C.sunflower)
    .put('window~2x1x4', 1, 8, 4, C.sunflower, 1).put('window~2x1x4', 12, 8, 4, C.sunflower, 1)
    .walls(1, 8, 1, 12, 8, 2, C.sky)
    .put('bed', 3, 8, 3, C.pink).put('tv', 6, 8, 2, C.black).put('bath', 8, 8, 3, C.white).put('lamp', 2, 8, 2, C.sunflower);
  k.part('The roof')
    .put('slope4~6x4x4', 1, 12, 1, C.tomato, 2).put('slope4~6x4x4', 7, 12, 1, C.tomato, 2)
    .put('slope4~6x4x4', 1, 12, 5, C.tomato).put('slope4~6x4x4', 7, 12, 5, C.tomato)
    .put('chimney~2x2x4', 9, 16, 4, C.brown);
  k.part('The garden')
    .put('tile2', 3, 1, 9, C.sunflower).put('tile2', 3, 1, 11, C.sunflower)
    .put('tree', 13, 1, 1, C.leaf).put('bush', 13, 1, 4, C.pink).put('bush', 13, 1, 6, C.lime)
    .put('fence~4x1x3', 6, 1, 13, C.white).put('fence~6x1x3', 10, 1, 13, C.white).put('fence', 0, 1, 13, C.white)
    .put('flower', 6, 1, 9, C.pink).put('flower', 8, 1, 9, C.sunflower).put('flower', 10, 1, 9, C.violet).put('sunflower', 12, 1, 9, C.sunflower).put('flower', 1, 1, 9, C.tomato)
    .put('pup', 7, 1, 11, C.brown).put('friend', 10, 1, 11, C.sky).put('mushroom', 15, 1, 9, C.tomato);
  return k;
}

export function castle(): Kit {
  const k = new Kit(), wall = C.grey;
  k.part('The ground').fill(0, 0, 0, 20, 18, C.lime);
  const towers = [[0, 0], [16, 0], [0, 12], [16, 12]];
  k.part('Four towers');
  for (const y of [1, 3, 5, 7, 9]) for (const [x, z] of towers) k.put('b44', x, y, z, y === 7 ? C.pink : C.violet);
  k.part('Walls and gate').put('arch~6x1x6', 7, 1, 14, C.sunflower).gap(8, 1, 14, 4, 5, 1);
  for (const y of [1, 3, 5]) k.fill(4, y, 14, 12, 1, wall, 2).fill(4, y, 1, 12, 1, wall, 2).fill(1, y, 4, 1, 8, wall, 2).fill(18, y, 4, 1, 8, wall, 2);
  k.teeth(5, 7, 14, 11, 'x').teeth(5, 7, 1, 11, 'x').teeth(1, 7, 4, 8, 'z').teeth(18, 7, 4, 8, 'z');
  k.part('The great hall').put('door', 9, 1, 9, C.brown).put('window', 7, 3, 6, C.sunflower, 1).put('window', 12, 3, 6, C.sunflower, 1)
    .walls(7, 1, 4, 6, 6, 2, C.white).put('chair', 9, 1, 5, C.tomato).put('chair', 10, 1, 5, C.tomato)
    .put('p66', 7, 5, 4, C.violet).put('b44', 8, 6, 5, C.white).put('window', 9, 8, 8, C.sunflower).fill(8, 8, 5, 4, 4, C.white, 2).put('dome~4x4x4', 8, 10, 5, C.sunflower);
  k.part('Roofs and flags');
  for (const [x, z] of towers) k.put('cone2~4x4x8', x, 11, z, C.teal);
  k.put('flag', 5, 9, 14, C.tomato).put('flag', 15, 9, 14, C.tomato)
    .put('friend', 6, 1, 16, C.sky).put('friend', 13, 1, 16, C.sky).put('tile2', 9, 1, 15, C.sunflower).put('tile2', 9, 1, 12, C.sunflower)
    .put('tree', 4, 1, 9, C.leaf).put('tree', 14, 1, 9, C.leaf).put('bush', 4, 1, 16, C.pink).put('bush', 14, 1, 16, C.pink);
  return k;
}

export function pirate(): Kit {
  const k = new Kit(), wood = C.brown;
  k.part('The hull').fill(3, 0, 1, 15, 4, wood, 2).fill(1, 2, 0, 18, 6, wood, 2).fill(1, 4, 0, 18, 6, C.tangerine);
  k.part('Sides and cannons');
  for (const x of [8, 11, 14]) k.put('b12', x, 5, -1, C.black, 1).put('b12', x, 5, 5, C.black, 1);
  k.fill(6, 5, 0, 12, 1, wood, 2).fill(6, 5, 5, 12, 1, wood, 2).fill(18, 5, 0, 1, 6, wood, 2)
    .put('p16', 17, 7, 2, C.sunflower).put('gift', 16, 5, 3, C.sunflower).put('round', 6, 5, 1, C.tangerine).put('round', 6, 5, 4, C.tangerine).put('round', 7, 5, 4, C.tangerine);
  k.part('The captain’s cabin').put('door', 5, 5, 2, C.tomato, 1).put('window', 1, 7, 2, C.sunflower, 1).put('window', 2, 7, 0, C.sunflower).put('window', 2, 7, 5, C.sunflower)
    .walls(1, 5, 0, 5, 6, 2, wood).fill(1, 9, 0, 5, 6, C.tomato)
    .put('fence', 1, 10, 0, C.sunflower).put('fence', 3, 10, 0, C.sunflower).put('fence', 1, 10, 5, C.sunflower).put('fence', 3, 10, 5, C.sunflower)
    .put('fence~4x1x2', 1, 10, 1, C.sunflower, 1).put('steer', 4, 10, 2, C.brown).put('friend', 3, 10, 2, C.tomato, 1);
  k.part('The big sail').put('pillar', 9, 5, 2, wood).put('pillar', 9, 5, 3, wood);
  for (const [i, c] of [C.white, C.tomato, C.white, C.tomato, C.white].entries()) k.put('b16', 9, 11 + i * 2, 0, c, 1);
  k.put('p16', 9, 21, 0, wood, 1).put('b12', 9, 22, 2, wood, 1).put('dish', 8, 24, 2, wood).put('friend', 8, 25, 2, C.sky, 1).put('flag', 9, 25, 3, C.black);
  k.part('The front sail').put('pillar', 14, 5, 2, wood).put('pillar', 14, 5, 3, wood);
  for (const [i, c] of [C.white, C.tomato, C.white].entries()) k.put('b14', 14, 11 + i * 2, 1, c, 1);
  k.put('p14', 14, 17, 1, wood, 1).put('b12', 14, 18, 2, wood, 1).put('flag', 14, 20, 2, C.black);
  return k;
}

export function train(): Kit {
  const k = new Kit();
  k.part('Ground and rails').fill(0, 0, 0, 24, 13, C.lime);
  for (const z of [8, 11]) for (const x of [0, 6, 12, 18]) k.put('p16', x, 1, z, C.grey);
  k.part('The platform').fill(0, 1, 0, 24, 6, C.grey, 2);
  k.part('The station').put('door', 7, 3, 3, C.teal).put('window~2x1x4', 4, 3, 3, C.white).put('window~2x1x4', 10, 3, 3, C.white)
    .walls(3, 3, 0, 10, 4, 2, C.sunflower).fill(2, 7, 0, 12, 4, C.white)
    .put('slope4~6x2x2', 2, 8, 0, C.tomato, 2).put('slope4~6x2x2', 8, 8, 0, C.tomato, 2).put('slope4~6x2x2', 2, 8, 2, C.tomato).put('slope4~6x2x2', 8, 8, 2, C.tomato);
  k.part('Clock tower');
  for (const y of [3, 5, 7, 9]) k.put('b22', 16, y, 1, y % 4 === 3 ? C.sunflower : C.white);
  k.put('p44', 15, 11, 0, C.white).put('b22', 16, 12, 0, C.sunflower).put('eye', 16, 12, 2, C.sunflower).put('eye', 17, 12, 2, C.sunflower).put('pyramid~4x4x4', 15, 14, 0, C.tomato)
    .put('chair', 14, 3, 3, C.sky).put('chair', 19, 3, 3, C.sky).put('friend', 20, 3, 4, C.pink).put('friend', 13, 3, 4, C.lime).put('lamp', 22, 3, 4, C.sunflower).put('lamp', 1, 3, 4, C.sunflower).put('pup', 21, 3, 2, C.brown);
  k.part('The engine');
  for (const x of [15, 18, 21]) k.put('wheel', x, 2, 8, C.tomato).put('wheel', x, 2, 11, C.tomato);
  k.fill(14, 4, 8, 10, 4, C.black).put('bumper', 24, 4, 8, C.sunflower)
    .put('window', 15, 7, 8, C.white).put('window', 15, 7, 11, C.white).put('p16', 9, 5, 9, C.black).put('p16', 9, 5, 10, C.black).walls(14, 5, 8, 4, 4, 2, C.tomato).put('p44', 14, 9, 8, C.navy)
    .put('b44', 18, 5, 8, C.tomato).put('b24', 22, 5, 8, C.tomato, 1).put('b24', 18, 7, 9, C.teal).put('b22', 22, 7, 9, C.teal).put('light', 24, 7, 9, C.white).put('light', 24, 7, 10, C.white)
    .put('dome', 18, 9, 9, C.sunflower).put('drum', 21, 9, 9, C.black).put('dish', 21, 11, 9, C.black);
  k.part('The wagon');
  for (const x of [5, 8]) k.put('wheel', x, 2, 8, C.tomato).put('wheel', x, 2, 11, C.tomato);
  k.fill(4, 4, 8, 8, 4, C.black);
  for (const z of [8, 11]) k.put('window', 5, 7, z, C.white).put('window', 8, 7, z, C.white);
  k.walls(4, 5, 8, 8, 4, 2, C.sky).fill(4, 9, 8, 8, 4, C.white);
  return k;
}

export function space(): Kit {
  const k = new Kit();
  k.part('Moon ground').fill(0, 0, 0, 20, 18, C.grey);
  k.part('The space house').put('door', 3, 1, 7, C.tangerine).put('porthole', 7, 1, 3, C.sunflower, 1).put('porthole', 0, 1, 3, C.sunflower, 1)
    .walls(0, 1, 0, 8, 8, 2, C.white).put('bed', 1, 1, 1, C.sky).put('tv', 4, 1, 1, C.black).put('chair', 5, 1, 4, C.tangerine, 2)
    .fill(0, 5, 0, 8, 8, C.navy).put('dome~6x6x6', 1, 6, 1, C.sky);
  k.part('The rocket').put('slope1~1x4x4', 13, 1, 10, C.tomato).put('slope1~1x4x4', 14, 1, 2, C.tomato, 2).put('slope1~1x4x4', 16, 1, 7, C.tomato, 1).put('slope1~1x4x4', 8, 1, 8, C.tomato, 3)
    .put('b44', 12, 1, 6, C.black).put('b44', 12, 3, 6, C.white).put('b44', 12, 5, 6, C.tomato).put('porthole', 13, 7, 9, C.sunflower)
    .fill(12, 7, 6, 4, 4, C.white, 2).fill(12, 9, 6, 4, 4, C.white, 2).put('b44', 12, 11, 6, C.tomato).put('b44', 12, 13, 6, C.white).put('cone2~4x4x8', 12, 15, 6, C.tomato);
  k.part('The moon car');
  for (const x of [2, 6]) k.put('wheel', x, 1, 12, C.sunflower).put('wheel', x, 1, 15, C.sunflower);
  k.fill(1, 3, 12, 8, 4, C.white).put('seat', 3, 4, 12, C.tangerine).put('seat', 3, 4, 14, C.tangerine).put('steer', 6, 4, 14, C.black).put('b24', 7, 4, 12, C.white, 1)
    .put('light', 9, 4, 12, C.white).put('light', 9, 4, 15, C.white).put('b22', 1, 4, 13, C.grey).put('pillar', 1, 6, 13, C.grey).put('lamp', 1, 12, 13, C.sky);
  k.part('Moon friends').put('pillar', 17, 1, 14, C.black).put('pillar', 18, 1, 14, C.black).put('tile4', 16, 7, 13, C.navy, 1).put('tile4', 18, 7, 13, C.navy, 1)
    .put('friend', 10, 1, 15, C.white).put('friend', 12, 1, 15, C.white).put('flag', 11, 1, 16, C.sunflower)
    .put('b22', 10, 1, 1, C.lime).put('eye', 10, 3, 2, C.lime).put('eye', 11, 3, 2, C.lime).put('b12', 10, 3, 1, C.lime).put('cone1', 10, 5, 1, C.pink).put('cone1', 11, 5, 1, C.pink)
    .put('rock', 17, 1, 1, C.black).put('rock~4x4x4', 16, 1, 3, C.violet).put('rock', 9, 1, 4, C.black).put('dish', 14, 1, 0, C.white);
  return k;
}

export function dragon(): Kit {
  const k = new Kit(), skin = C.lime;
  k.part('Legs and tail');
  for (const y of [0, 2]) for (const x of [5, 11]) for (const z of [2, 4]) k.put('b22', x, y, z, y ? skin : C.leaf);
  k.put('b22', -2, 0, 3, skin).put('cone1', -2, 2, 3, C.tomato).put('cone1', -2, 2, 4, C.tomato).put('b23', -1, 2, 3, skin).put('b23', 1, 4, 3, skin);
  k.part('The body').fill(4, 4, 2, 10, 4, C.sunflower, 2).fill(3, 6, 2, 8, 4, skin, 2).put('b24', 11, 6, 2, skin, 1);
  for (const x of [3, 5, 7, 9]) k.put('pyramid', x, 8, 3, C.tomato);
  k.part('The wings').put('wingl', 5, 6, 6, C.violet).put('wingl', 8, 6, 6, C.violet).put('wingr', 5, 6, -4, C.violet).put('wingr', 8, 6, -4, C.violet);
  k.part('Neck and head').put('b23', 11, 8, 3, skin).put('b23', 12, 10, 3, skin).put('b23', 13, 12, 3, skin).put('p44', 13, 14, 2, C.sunflower)
    .put('b16', 13, 15, 2, skin).put('b16', 13, 15, 3, skin).put('b16', 13, 15, 4, skin).put('b16', 13, 15, 5, skin)
    .put('eye', 15, 17, 5, skin).put('eye', 15, 17, 2, skin, 2).fill(13, 17, 2, 3, 4, skin, 2).put('round', 18, 17, 3, C.leaf).put('round', 18, 17, 4, C.leaf)
    .put('cone1', 13, 19, 2, C.sunflower).put('cone1', 13, 19, 5, C.sunflower).put('pyramid', 13, 19, 3, C.tomato);
  k.part('A puff of fire').put('nose', 19, 15, 3, C.tangerine);
  k.part('The treasure').fill(0, 0, 13, 16, 6, C.grey).put('pine', 0, 1, 15, C.teal).put('tree', 14, 1, 16, C.leaf).put('mushroom', 5, 1, 13, C.tomato).put('mushroom', 10, 1, 14, C.tomato).put('flower', 2, 1, 13, C.pink).put('flower', 11, 1, 15, C.violet);
  for (const [x, z, y] of [[6, 14, 1], [7, 15, 1], [8, 14, 1], [9, 16, 1], [6, 16, 1], [7, 17, 1], [10, 15, 1], [8, 16, 1]]) k.put('round', x, y, z, C.sunflower);
  k.put('gift', 3, 1, 14, C.violet).put('gift', 11, 1, 16, C.sky).put('gift', 12, 1, 13, C.tomato)
    .put('dish', 1, 1, 17, C.brown).put('dome', 1, 2, 17, C.pink).put('dish', 4, 1, 17, C.brown).put('dome', 4, 2, 17, C.sky)
    .put('rock', 0, 1, 13, C.black).put('rock', 14, 1, 14, C.black).put('friend', 9, 1, 13, C.white, 2).put('star', 8, 3, 14, C.sunflower).put('cone1', 7, 3, 15, C.pink);
  return k;
}

export function treehouse(): Kit {
  const k = new Kit();
  k.part('Grass and roots').fill(0, 0, 0, 14, 14, C.lime).fill(8, 0, 14, 2, 6, C.sunflower);
  k.part('The trunk');
  for (const y of [1, 3, 5, 7]) k.put('b44', 5, y, 5, C.brown);
  for (const [x, z] of [[2, 2], [11, 2], [2, 11], [11, 11]]) k.put('pillar~1x1x8', x, 1, z, C.brown);
  k.part('The platform').fill(2, 9, 2, 10, 10, C.tangerine).put('stairs~2x8x8', 8, 1, 12, C.brown)
    .put('fence~6x1x2', 2, 10, 11, C.white).put('fence', 10, 10, 11, C.white).put('fence~4x1x2', 2, 10, 2, C.white).put('fence~6x1x2', 6, 10, 2, C.white)
    .put('fence~4x1x2', 11, 10, 3, C.white, 1).put('fence~4x1x2', 11, 10, 7, C.white, 1).put('fence~4x1x2', 2, 10, 3, C.white, 1).put('fence~4x1x2', 2, 10, 7, C.white, 1);
  k.part('The little house').put('door', 6, 10, 8, C.tomato).put('window', 8, 12, 5, C.sunflower, 1).put('window', 3, 12, 5, C.sunflower, 1).put('window', 5, 12, 3, C.sunflower)
    .walls(3, 10, 3, 6, 6, 2, C.sky).put('bed', 4, 10, 4, C.pink).put('lamp', 7, 10, 4, C.sunflower);
  k.part('All the leaves').fill(2, 14, 2, 8, 8, C.leaf)
    .put('bush~4x4x4', 2, 15, 2, C.leaf).put('bush~4x4x4', 6, 15, 2, C.lime).put('bush~4x4x4', 2, 15, 6, C.lime).put('bush~4x4x4', 6, 15, 6, C.leaf).put('bush~4x4x4', 4, 19, 4, C.leaf);
  k.part('Under the tree').put('table', 9, 1, 9, C.brown).put('chair', 9, 1, 11, C.tomato, 2).put('chair', 10, 1, 8, C.sky).put('friend', 7, 1, 11, C.pink).put('pup', 4, 1, 11, C.brown)
    .put('mushroom', 1, 1, 4, C.tomato).put('mushroom', 0, 1, 5, C.tomato).put('mushroom~2x2x4', 0, 1, 7, C.tomato).put('flower', 12, 1, 5, C.pink).put('flower', 13, 1, 7, C.violet).put('flower', 13, 1, 9, C.sunflower)
    .put('flower', 5, 1, 13, C.pink).put('flower', 3, 1, 13, C.sunflower).put('bush', 0, 1, 0, C.lime).put('bush', 12, 1, 0, C.pink).put('rock', 0, 1, 12, C.grey).put('grass', 10, 1, 1, C.lime).put('grass', 4, 1, 1, C.lime).put('log', 6, 1, 1, C.brown).put('sunflower', 13, 1, 12, C.sunflower);
  return k;
}

export function bridge(car: Row[]): Kit {
  const k = new Kit();
  k.part('River and banks').fill(0, 0, 0, 8, 14, C.lime).fill(8, 0, 0, 16, 14, C.sky).fill(24, 0, 0, 8, 14, C.lime);
  k.part('Arches and ramps');
  for (const x of [8, 16]) for (const z of [2, 4, 7]) k.put('arch~8x1x4', x, 1, z, C.grey);
  k.put('gentle~6x8x4', 0, 1, 2, C.black, 3).put('gentle~6x8x4', 24, 1, 2, C.black, 1);
  k.part('The road').fill(8, 5, 2, 16, 6, C.black);
  for (const x of [8, 12, 16, 20]) k.put('fence~4x1x3', x, 6, 2, C.sunflower).put('fence~4x1x3', x, 6, 7, C.sunflower);
  k.part('The tall towers');
  for (const y of [1, 3, 5, 7, 9, 11, 13]) for (const x of [9, 21]) for (const z of [0, 8]) k.put('b22', x, y, z, y % 4 === 1 ? C.tomato : C.white);
  for (const x of [9, 21]) k.put('b24', x, 15, 0, C.tomato, 1).put('b24', x, 15, 6, C.tomato, 1).put('b23', x, 17, 2, C.tomato, 1).put('b23', x, 17, 5, C.tomato, 1).put('pyramid', x, 17, 0, C.sunflower).put('pyramid', x, 17, 8, C.sunflower).put('flag', x, 19, 5, C.sky);
  k.part('A car for the bridge').model(car, 11, 6, 3);
  k.part('By the river').put('tree', 1, 1, 11, C.leaf).put('pine', 4, 1, 10, C.teal).put('tree', 28, 1, 11, C.tangerine).put('pine', 26, 1, 9, C.teal)
    .put('flower', 7, 1, 12, C.pink).put('flower', 24, 1, 12, C.violet).put('friend', 6, 1, 12, C.tomato, 1).put('rock', 9, 1, 12, C.grey).put('rock', 21, 1, 12, C.grey)
    .put('b24', 13, 1, 11, C.tangerine).put('slope2', 17, 1, 11, C.tangerine, 1).put('sail', 14, 3, 11, C.white).put('friend', 13, 3, 12, C.lime, 1);
  return k;
}

export function playground(): Kit {
  const k = new Kit();
  k.part('Grass').fill(0, 0, 0, 20, 18, C.lime);
  k.part('The slide');
  for (const [x, z] of [[7, 1], [10, 1], [7, 4], [10, 4]]) k.put('pillar', x, 1, z, C.tomato);
  k.put('p44', 7, 7, 1, C.sunflower).put('stairs~2x6x6', 1, 1, 2, C.violet, 3).put('slope2~2x6x6', 11, 1, 2, C.sky, 1);
  for (const [x, z] of [[7, 1], [10, 1], [7, 4], [10, 4]]) k.put('pillar', x, 8, z, C.tomato);
  k.put('pyramid~4x4x4', 7, 14, 1, C.violet);
  k.part('Sandpit').fill(1, 1, 10, 6, 6, C.sunflower).ring(1, 2, 10, 6, 6, C.tangerine)
    .put('drum', 3, 2, 12, C.sunflower).put('cone1', 3, 4, 12, C.sunflower).put('cone1', 4, 4, 13, C.sunflower).put('round', 2, 2, 14, C.sky).put('friend', 5, 2, 12, C.pink);
  k.part('Climbing tunnel');
  for (const [i, c] of [C.tomato, C.tangerine, C.sunflower, C.leaf, C.sky, C.violet].entries()) k.put('arch', 9 + i, 1, 8, c, 1);
  k.part('Seesaw and roundabout').put('b12', 11, 1, 14, C.black, 1).put('p16', 9, 3, 14, C.pink).put('p16', 9, 3, 15, C.pink).put('friend', 9, 4, 14, C.sunflower, 1).put('friend', 14, 4, 15, C.teal, 3)
    .put('drum', 17, 1, 9, C.black).put('p44', 16, 3, 8, C.tomato).put('friend', 16, 4, 8, C.lime).put('friend', 19, 4, 11, C.violet, 2).put('drum', 17, 4, 9, C.sunflower);
  k.part('Fences and fun');
  for (const x of [0, 6, 12]) k.put('fence~6x1x3', x, 1, 0, C.white);
  k.put('fence~6x1x3', 19, 1, 1, C.white, 1).put('fence~6x1x3', 0, 1, 1, C.white, 1);
  k.put('spring', 17, 1, 13, C.pink).put('spring', 17, 1, 15, C.sky).put('music4', 1, 1, 8, C.tomato).put('music4', 5, 1, 8, C.sunflower)
    .put('tree', 17, 1, 5, C.leaf).put('bush', 8, 1, 16, C.pink).put('tree', 15, 1, 16, C.leaf).put('flower', 1, 1, 7, C.tomato).put('flower', 3, 1, 7, C.violet).put('flower', 5, 1, 7, C.pink).put('friend', 8, 8, 2, C.tomato).put('fence~4x1x3', 0, 1, 7, C.white, 1).put('fence~4x1x3', 19, 1, 14, C.white, 1).put('heart', 8, 1, 6, C.tomato).put('sunflower', 14, 1, 17, C.sunflower).put('sofa', 10, 1, 16, C.brown).put('pup', 13, 1, 6, C.brown).put('flower', 7, 1, 15, C.violet).put('flower', 0, 1, 17, C.pink).put('flower', 2, 1, 17, C.sunflower);
  return k;
}

export function airport(plane: Row[]): Kit {
  const k = new Kit();
  k.part('Grass and runway').fill(0, 0, 0, 26, 8, C.lime).fill(0, 0, 8, 26, 16, C.black);
  for (const x of [11, 16, 21]) k.put('tile4', x, 1, 15, C.white);
  k.part('Waiting room').put('window~6x1x4', 1, 1, 5, C.sunflower).put('door', 8, 1, 5, C.teal).put('window~4x1x4', 11, 1, 5, C.sunflower).put('window~4x1x4', 0, 1, 1, C.sunflower, 1)
    .walls(0, 1, 0, 16, 6, 2, C.white).put('sofa', 1, 1, 1, C.tomato).put('chair', 6, 1, 1, C.sky).put('chair', 7, 1, 1, C.sky).put('table', 10, 1, 2, C.brown).put('friend', 8, 1, 3, C.pink)
    .fill(0, 5, 0, 16, 6, C.sky).put('b16', 5, 6, 4, C.tomato).put('star', 7, 8, 4, C.sunflower);
  k.part('Control tower');
  for (const y of [1, 3, 5, 7, 9, 11]) k.put('b44', 19, y, 1, y % 4 === 1 ? C.white : C.tomato);
  k.put('p66', 18, 13, 0, C.grey).put('window~4x1x4', 19, 14, 5, C.sky).put('window~4x1x4', 19, 14, 0, C.sky).put('window~4x1x4', 18, 14, 1, C.sky, 1).put('window~4x1x4', 23, 14, 1, C.sky, 1)
    .walls(18, 14, 0, 6, 6, 2, C.white).put('friend', 20, 14, 2, C.navy).put('p66', 18, 18, 0, C.tomato).put('siren', 20, 19, 2, C.tomato).put('pillar', 21, 19, 3, C.black);
  k.part('The airplane').model(plane, 1, 1, 9);
  k.part('The helicopter').fill(15, 1, 17, 8, 6, C.sunflower).put('wheel1', 17, 2, 19, C.grey).put('wheel1', 17, 2, 20, C.grey).put('wheel1', 20, 2, 19, C.grey).put('wheel1', 20, 2, 20, C.grey).put('b24', 17, 4, 19, C.sky).put('cockpit', 19, 6, 19, C.sky).put('b22', 17, 6, 19, C.sky).put('b14', 14, 8, 19, C.sky).put('p12', 14, 10, 19, C.tomato).put('p24', 18, 8, 19, C.navy).put('rotor', 15, 9, 16, C.grey);
  k.part('Ready to fly').put('friend', 13, 1, 12, C.tangerine, 3).put('friend', 14, 1, 11, C.sky, 3).put('gift', 15, 1, 12, C.pink).put('b22', 23, 1, 12, C.brown).put('b12', 23, 3, 12, C.tomato).put('flag', 24, 1, 8, C.tangerine)
    .put('lamp', 0, 1, 23, C.sunflower).put('lamp', 5, 1, 23, C.sunflower).put('lamp', 10, 1, 23, C.sunflower).put('lamp', 24, 1, 23, C.sunflower).put('bush', 16, 1, 1, C.lime).put('tree', 24, 1, 1, C.leaf);
  return k;
}
