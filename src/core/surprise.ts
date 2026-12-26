import { COLORS, PARTS, type Group } from './parts';

export interface Surprise { p: string; c: number }
/** One piece from each row, so the three always make something together. */
const MIX: Group[][] = [['bricks', 'plates', 'roofs'], ['house', 'home', 'wheels', 'vehicles'], ['nature', 'fun']];

/** Three random pieces in three different colours. */
export function openSurprise(rnd: () => number = Math.random): Surprise[] {
  const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)];
  const colors = COLORS.map((_, i) => i);
  return MIX.map((groups) => {
    const group = pick(groups);
    const [c] = colors.splice(Math.floor(rnd() * colors.length), 1);
    return { p: pick(PARTS.filter((x) => x.group === group && !x.hidden)).id, c };
  });
}
