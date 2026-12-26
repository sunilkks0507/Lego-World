import { PART } from './parts';
import type { Brick } from './grid';

/** What a visitor would like to find in town. Only pieces the child placed count. */
export interface Wish {
  id: string;
  name: string;
  /** Said by the visitor. */
  text: string;
  thanks: string;
  /** How the visitor looks. */
  color: number;
  hat: number;
  /** What to show in the picture: pieces and their colours. */
  show: [part: string, color: number][];
  /** One entry for each thing that is needed: how many there are now, and how many are wanted. */
  needs: (own: Brick[]) => [now: number, want: number][];
}
const n = (own: Brick[], base: string[], ok: (b: Brick) => boolean = () => true) => own.filter((b) => base.includes(PART[b.p].base) && ok(b)).length;
const tall = (b: Brick) => PART[b.p].h, wide = (b: Brick) => PART[b.p].w;
const WINDOWS = ['window', 'tallwin', 'porthole'], TREES = ['tree', 'pine', 'palm', 'bigtree'], LAMP = ['lamp', 'lampoff'];

export const WISHES: Wish[] = [
  { id: 'reddoor', name: 'Pip', text: 'I would love a house with a big red door!', thanks: 'A big red door! I can find my way home now.', color: 0, hat: 1, show: [['door~3x1x6', 0]], needs: (o) => [[n(o, ['door'], (b) => b.c === 0 && tall(b) >= 6), 1]] },
  { id: 'garden', name: 'Fern', text: 'Can you plant a garden with 3 flowers and 2 trees?', thanks: 'It smells lovely here!', color: 4, hat: 2, show: [['flower', 9], ['tree', 4]], needs: (o) => [[n(o, ['flower', 'sunflower']), 3], [n(o, TREES), 2]] },
  { id: 'bedroom', name: 'Doze', text: 'I am so sleepy. Is there a bed and a lamp for me?', thanks: 'Night night! What a cosy bed.', color: 7, hat: 0, show: [['bed', 6], ['lamp', 2]], needs: (o) => [[n(o, ['bed']), 1], [n(o, LAMP), 1]] },
  { id: 'dinner', name: 'Olive', text: 'Let us have dinner! We need a table, 2 chairs and a cooker.', thanks: 'Dinner is ready. Yum!', color: 3, hat: 1, show: [['table', 12], ['chair', 0], ['cooker', 10]], needs: (o) => [[n(o, ['table']), 1], [n(o, ['chair']), 2], [n(o, ['cooker']), 1]] },
  { id: 'view', name: 'Sunny', text: 'I like a big view. Please build a really wide window!', thanks: 'I can see the whole sea!', color: 2, hat: 4, show: [['window~4x1x4', 6]], needs: (o) => [[n(o, WINDOWS, (b) => wide(b) >= 4), 1]] },
  { id: 'smoke', name: 'Cinder', text: 'My dream house has a door, 2 windows and a chimney.', thanks: 'My dream house! Thank you!', color: 11, hat: 3, show: [['chimney', 12], ['window', 2], ['door', 5]], needs: (o) => [[n(o, ['door']), 1], [n(o, WINDOWS), 2], [n(o, ['chimney']), 1]] },
  { id: 'song', name: 'Melody', text: 'Could you lay a path of 5 music tiles? I love to dance!', thanks: 'La la la! What a song!', color: 9, hat: 4, show: [['music', 9]], needs: (o) => [[n(o, ['music', 'music4']), 5]] },
  { id: 'marbles', name: 'Rollo', text: 'I want to roll marbles! We need a starter, a slide and a bell.', thanks: 'Ding! Again, again!', color: 8, hat: 0, show: [['mstart', 8], ['mslide', 1], ['mbell', 2]], needs: (o) => [[n(o, ['mstart']), 1], [n(o, ['mslide']), 1], [n(o, ['mbell']), 1]] },
  { id: 'bath', name: 'Bubbles', text: 'I am all muddy. Please may I have a bath?', thanks: 'Splish splash! So clean!', color: 6, hat: 0, show: [['bath', 10]], needs: (o) => [[n(o, ['bath']), 1]] },
  { id: 'trip', name: 'Zoom', text: 'I want to go for a drive. Can you build something with 4 wheels and a seat?', thanks: 'Beep beep! Off we go!', color: 1, hat: 3, show: [['wheel', 2], ['seat', 0]], needs: (o) => [[o.reduce((k, b) => k + (PART[b.p].group === 'wheels' ? (b.p === 'axle' ? 2 : 1) : 0), 0), 4], [n(o, ['seat', 'saddle']), 1]] },
  { id: 'tower', name: 'Skye', text: 'I want to touch the clouds. Build something 12 bricks high with a flag!', thanks: 'I can almost touch the clouds!', color: 5, hat: 5, show: [['drum', 6], ['flag', 0]], needs: (o) => [[Math.floor(Math.max(0, ...o.map((b) => b.y + tall(b))) / 2), 12], [n(o, ['flag']), 1]] },
  { id: 'castle', name: 'Royal', text: 'Every town needs a castle! Use 4 cones and a really big arch.', thanks: 'A castle fit for a king and a queen!', color: 8, hat: 6, show: [['cone2', 8], ['arch~6x1x6', 11]], needs: (o) => [[n(o, ['cone1', 'cone2']), 4], [n(o, ['arch'], (b) => wide(b) >= 6), 1]] },
];
export const granted = (w: Wish, own: Brick[]) => w.needs(own).every(([now, want]) => now >= want);
