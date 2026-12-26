import { C } from './parts';
import { eachCell, type Loose } from './grid';

const PLATES: [string, number, number][] = [['p66', 6, 6], ['p44', 4, 4], ['p24', 4, 2], ['p24', 2, 4], ['p22', 2, 2], ['p16', 6, 1], ['p16', 1, 6], ['p14', 4, 1], ['p14', 1, 4], ['p12', 2, 1], ['p12', 1, 2], ['p11', 1, 1]];
const BRICKS: [string, number, number][] = [['b44', 4, 4], ['b24', 4, 2], ['b24', 2, 4], ['b23', 3, 2], ['b23', 2, 3], ['b22', 2, 2], ['b16', 6, 1], ['b16', 1, 6], ['b14', 4, 1], ['b14', 1, 4], ['b13', 3, 1], ['b13', 1, 3], ['b12', 2, 1], ['b12', 1, 2], ['b11', 1, 1]];

/** Helps to write big models: it knows what is already there, so walls close around doors and windows. */
export class Kit {
  /** Named parts of the model, built one after the other. */
  parts: { name: string; bricks: Loose[] }[] = [];
  private full = new Set<string>();

  part(name: string): this { this.parts.push({ name, bricks: [] }); return this; }
  put(p: string, x: number, y: number, z: number, c = 0, r = 0): this {
    const b = { p, x, y, z, r, c };
    eachCell(b, (i, j, k) => { this.full.add(`${i},${j},${k}`); });
    this.parts[this.parts.length - 1].bricks.push(b);
    return this;
  }
  /** Copy another model in. */
  model(rows: [p: string, x: number, y: number, z: number, r: number, c: number][], x: number, y: number, z: number): this {
    for (const [p, i, j, k, r, c] of rows) this.put(p, x + i, y + j, z + k, c, r);
    return this;
  }
  /** Cover a rectangle with plates (`tall` 1) or bricks (`tall` 2), leaving out whatever is taken. */
  fill(x: number, y: number, z: number, w: number, d: number, c: number, tall: 1 | 2 = 1): this {
    const free = (i: number, k: number) => i < x + w && k < z + d && !this.full.has(`${i},${y},${k}`) && (tall === 1 || !this.full.has(`${i},${y + 1},${k}`));
    for (let k = z; k < z + d; k++) for (let i = x; i < x + w; i++) {
      if (!free(i, k)) continue;
      const [p, pw, pd] = (tall === 1 ? PLATES : BRICKS).find(([, pw, pd]) => {
        for (let a = 0; a < pw; a++) for (let b = 0; b < pd; b++) if (!free(i + a, k + b)) return false;
        return true;
      })!;
      this.put(p, i, y, k, c, pw < pd ? 1 : 0);
    }
    return this;
  }
  /** Keep a space open, so walls do not close a gateway. */
  gap(x: number, y: number, z: number, w: number, h: number, d: number): this {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < d; k++) this.full.add(`${x + i},${y + j},${z + k}`);
    return this;
  }
  /** One layer of bricks all the way round a room. Every other layer overlaps the corners the other way. */
  ring(x: number, y: number, z: number, w: number, d: number, c: number): this {
    const o = (y >> 1) & 1;
    this.fill(x + o, y, z, w - 2 * o, 1, c, 2).fill(x + o, y, z + d - 1, w - 2 * o, 1, c, 2);
    return this.fill(x, y, z + 1 - o, 1, d - 2 + 2 * o, c, 2).fill(x + w - 1, y, z + 1 - o, 1, d - 2 + 2 * o, c, 2);
  }
  walls(x: number, y: number, z: number, w: number, d: number, layers: number, c: number): this {
    for (let i = 0; i < layers; i++) this.ring(x, y + i * 2, z, w, d, c);
    return this;
  }
  /** Little blocks along the top of a castle wall, with gaps in between. */
  teeth(x: number, y: number, z: number, n: number, along: 'x' | 'z', c = C.white): this {
    for (let i = 0; i < n; i += 2) this.put('b11', along === 'x' ? x + i : x, y, along === 'z' ? z + i : z, c);
    return this;
  }
}
