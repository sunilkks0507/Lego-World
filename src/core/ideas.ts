import { PART } from './parts';
import type { Brick } from './grid';

/** Friendly challenges for free building. Only pieces the child placed themselves count. */
export interface Idea {
  id: string;
  text: string;
  icon: string;
  goal: number;
  count: (own: Brick[]) => number;
}
const of = (...ids: string[]) => (own: Brick[]) => own.filter((b) => ids.includes(PART[b.p].base)).length;

export const IDEAS: Idea[] = [
  { id: 'first', text: 'Snap on 5 pieces', icon: 'b22', goal: 5, count: (o) => o.length },
  { id: 'tall', text: 'Build a tower 8 bricks high', icon: 'drum', goal: 8, count: (o) => Math.floor(Math.max(0, ...o.map((b) => b.y + PART[b.p].h)) / 2) },
  { id: 'rainbow', text: 'Use 7 different colours', icon: 'bush', goal: 7, count: (o) => new Set(o.map((b) => b.c)).size },
  { id: 'creature', text: 'Make a creature with 2 eyes', icon: 'eye', goal: 2, count: of('eye') },
  { id: 'garden', text: 'Plant 6 flowers', icon: 'flower', goal: 6, count: of('flower', 'sunflower') },
  { id: 'car', text: 'Put 4 wheels on something', icon: 'wheel', goal: 4, count: (o) => o.filter((b) => PART[b.p].group === 'wheels').reduce((n, b) => n + (b.p === 'axle' ? 2 : 1), 0) },
  { id: 'windows', text: 'Build a home with 3 windows', icon: 'window', goal: 3, count: of('window', 'tallwin', 'porthole') },
  { id: 'forest', text: 'Grow a forest of 6 trees', icon: 'tree', goal: 6, count: of('tree', 'pine', 'bigtree', 'palm') },
  { id: 'bounce', text: 'Make a trail of 4 bouncy pads', icon: 'spring', goal: 4, count: of('spring') },
  { id: 'lamps', text: 'Light up the night with 6 lamps', icon: 'lamp', goal: 6, count: of('lamp') },
  { id: 'arches', text: 'Make a tunnel with 3 arches', icon: 'arch', goal: 3, count: of('arch') },
  { id: 'big', text: 'Build something huge: 150 pieces', icon: 'cone2', goal: 150, count: (o) => o.length },
];
