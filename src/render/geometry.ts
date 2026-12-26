import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PART, flat } from '../core/parts';

/**
 * Pieces are drawn in up to three layers: `tint` takes the colour the child picked,
 * `fixed` keeps its own colours (trunks, glass, tyres), and `glow` ignores shading (lamps).
 */
export interface PartGeometry {
  tint: THREE.BufferGeometry;
  fixed?: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
  /** Doors that move, each with its own layers. */
  leaves?: Leaf[];
}
export interface Leaf {
  tint?: THREE.BufferGeometry;
  fixed?: THREE.BufferGeometry;
  /** Where it hangs. A `swing` leaf turns around this point, and a `roll` leaf rolls up to this height. */
  at: [x: number, y: number, z: number];
  kind: 'swing' | 'roll';
  /** Which way it swings. */
  dir: 1 | -1;
}
/** Where a door leaf is when it is `open` by 0 to 1. */
export function leafMatrix(l: Leaf, open: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const [x, y, z] = l.at;
  if (l.kind === 'roll') return out.makeScale(1, 1 - open * 0.72, 1).setPosition(x, y, z);
  return out.makeRotationY(l.dir * -1.9 * open).setPosition(x, y, z);
}
type Geo = THREE.BufferGeometry;

const GAP = 0.02;

function clean(g: Geo): Geo {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) if (name !== 'position' && name !== 'normal') out.deleteAttribute(name);
  return out;
}
const merge = (list: Geo[]): Geo => mergeGeometries(list.map(clean))!;
const move = (g: Geo, x: number, y: number, z: number) => g.translate(x, y, z);

function painted(g: Geo, hex: string): Geo {
  const out = clean(g);
  const c = new THREE.Color(hex);
  const n = out.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return out;
}
const mergePainted = (list: Geo[]): Geo => mergeGeometries(list)!;

/** A box with soft edges, from 44 triangles. Sits on y = 0, centred on x and z. */
export function softBox(w: number, h: number, d: number, r = 0.05): Geo {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const half = [w / 2, h / 2, d / 2];
  // Three vertices per corner, one for each face it belongs to.
  const vid = (sx: number, sy: number, sz: number, axis: number) =>
    ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + axis;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1])
    for (let axis = 0; axis < 3; axis++) {
      const s = [sx, sy, sz];
      const v = s.map((sg, i) => sg * (half[i] - (i === axis ? 0 : r)));
      pos.push(v[0], v[1] + h / 2, v[2]);
      nor.push(...[0, 1, 2].map((i) => (i === axis ? s[i] : 0)));
    }
  const tri = (a: number, b: number, c: number) => {
    // Wind outwards: the shape is convex around (0, h/2, 0).
    const p = (i: number) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1] - h / 2, pos[i * 3 + 2]);
    const [A, B, D] = [p(a), p(b), p(c)];
    const n = B.clone().sub(A).cross(D.clone().sub(A));
    if (n.dot(A.add(B).add(D)) < 0) idx.push(a, c, b); else idx.push(a, b, c);
  };
  const quad = (a: number, b: number, c: number, d2: number) => { tri(a, b, c); tri(a, c, d2); };
  const S = [-1, 1];
  const corner = (axis: number, s: number, u: number, v: number, own: number) => {
    const c = [0, 0, 0];
    c[axis] = s; c[(axis + 1) % 3] = u; c[(axis + 2) % 3] = v;
    return vid(c[0], c[1], c[2], own);
  };
  for (let axis = 0; axis < 3; axis++) {
    for (const s of S) quad(corner(axis, s, -1, -1, axis), corner(axis, s, 1, -1, axis), corner(axis, s, 1, 1, axis), corner(axis, s, -1, 1, axis));
    const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
    for (const u of S) for (const v of S)
      quad(corner(axis, -1, u, v, a1), corner(axis, 1, u, v, a1), corner(axis, 1, u, v, a2), corner(axis, -1, u, v, a2));
  }
  for (const x of S) for (const y of S) for (const z of S) tri(vid(x, y, z, 0), vid(x, y, z, 1), vid(x, y, z, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return clean(g);
}

/** Snapton studs are soft-cornered squares, so bricks have a look of their own. */
export function stud(simple = false): Geo {
  const s = new THREE.Shape();
  const n = 12, r = 0.29;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    const k = r / Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, 0.25);
    const x = Math.cos(a) * k, y = Math.sin(a) * k;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(s, {
    depth: simple ? 0.13 : 0.1, bevelEnabled: !simple, bevelSegments: 1, bevelThickness: 0.04, bevelSize: 0.04, bevelOffset: -0.04, steps: 1, curveSegments: 1,
  });
  g.rotateX(-Math.PI / 2);
  return clean(g);
}

function studs(w: number, d: number, y: number): Geo[] {
  const out: Geo[] = [];
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push(move(stud(), x + 0.5 - w / 2, y, z + 0.5 - d / 2));
  return out;
}

/** Extrude a side view (points are [z, y]) across the width of the piece. */
function profile(points: [number, number][], width: number): Geo {
  const s = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
  const b = 0.04;
  const g = new THREE.ExtrudeGeometry(s, { depth: width - GAP - 2 * b, bevelEnabled: true, bevelSegments: 1, bevelThickness: b, bevelSize: b, bevelOffset: -b, steps: 1 });
  g.translate(0, 0, -(width - GAP - 2 * b) / 2);
  g.rotateY(-Math.PI / 2);
  return clean(g);
}
/** Extrude a front view (points are [x, y]) through the depth of the piece. */
function front(shape: THREE.Shape, depth: number, bevel = 0.03): Geo {
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelSegments: 1, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, steps: 1, curveSegments: 6 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return clean(g);
}
const rect = (x0: number, y0: number, x1: number, y1: number) =>
  new THREE.Shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);
/** A wall with a doorway cut up from the floor. */
const doorway = (w: number, h: number, open: number, top: number) =>
  new THREE.Shape([[-w / 2, 0], [-open, 0], [-open, top], [open, top], [open, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => new THREE.Vector2(x, y)));
const hole = (x0: number, y0: number, x1: number, y1: number) =>
  new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x0, y1), new THREE.Vector2(x1, y1), new THREE.Vector2(x1, y0)]);

/** A turned shape with softened rims. Points are [radius, y]. */
const lathe = (points: [number, number][], seg = 20): Geo =>
  clean(new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg));
const tube = (r: number, h: number, seg = 20): Geo =>
  lathe([[0, 0], [r, 0], [r, h - 0.05], [r - 0.05, h], [0, h]], seg);
const ball = (r: number, x: number, y: number, z: number, detail = 2): Geo => move(new THREE.IcosahedronGeometry(r, detail), x, y, z);
const disc = (r: number, t: number, z: number, x = 0, y = 0): Geo => {
  const g = new THREE.CylinderGeometry(r, r, t, 18);
  g.rotateX(Math.PI / 2);
  return move(g, x, y, z);
};

const TYRE = '#34343f', GLASS = '#bfe8ff';
/** Extrude a view from above (points are [x, z]) upwards. */
function slab(points: [number, number][], h: number): Geo {
  const b = 0.04;
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h - 2 * b, bevelEnabled: true, bevelSegments: 1, bevelThickness: b, bevelSize: b, bevelOffset: -b, steps: 1 });
  g.rotateX(-Math.PI / 2);
  return clean(g.translate(0, b, 0));
}
/** Extrude a side view (points are [x, y]), centred on z. */
const side = (points: [number, number][], depth: number, z: number): Geo =>
  move(front(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), depth), 0, 0, z);
/** A round bar lying along x. */
const along = (r: number, len: number, x: number, y: number): Geo => {
  const g = new THREE.CylinderGeometry(r, r, len, 18);
  g.rotateZ(Math.PI / 2);
  return move(g, x, y, 0);
};
/** A round bar between two points. */
function rod(a: [number, number, number], b: [number, number, number], r: number): Geo {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), dir = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, dir.length(), 9);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const c = from.add(to).multiplyScalar(0.5);
  return move(g, c.x, c.y, c.z);
}
/** The rim and the glass of a headlight, facing +x. */
const ring = (r: number, t: number, x: number): Geo => move(new THREE.TorusGeometry(r, t, 8, 20).rotateY(Math.PI / 2), x, 0.5, 0);
const lens = (r: number, x: number): Geo => along(r, 0.06, x, 0.5);

/** Grow a whole piece the same amount every way. */
function grown(id: string): PartGeometry {
  const p = PART[id], b = PART[p.base], from = geometryOf(p.base);
  const grow = (g?: Geo) => g?.clone().scale(p.w / b.w, p.h / b.h, p.d / b.d);
  return { tint: grow(from.tint)!, fixed: grow(from.fixed), glow: grow(from.glow) };
}
/** Bars that split a window into panes. */
const bars = (x0: number, x1: number, y0: number, y1: number, nx: number, ny: number): Geo[] => [
  ...Array.from({ length: nx }, (_, i) => move(softBox(0.09, y1 - y0, 0.3, 0.02), x0 + ((x1 - x0) * (i + 1)) / (nx + 1), y0, 0)),
  ...Array.from({ length: ny }, (_, i) => move(softBox(x1 - x0, 0.09, 0.3, 0.02), 0, y0 + ((y1 - y0) * (i + 1)) / (ny + 1) - 0.045, 0)),
];
/** A door leaf that hangs at one side. `k` is 1 for the left hinge and -1 for the right one. */
function doorLeaf(wide: number, tall: number, k: 1 | -1, x: number, z: number): Leaf {
  const knob = Math.min(1.25, tall * 0.52);
  return {
    kind: 'swing', dir: k, at: [x, 0, z],
    tint: merge([move(softBox(wide, tall, 0.1, 0.03), (k * wide) / 2, 0.06, 0), move(softBox(wide * 0.62, tall * 0.3, 0.13, 0.02), (k * wide) / 2, tall * 0.6, 0)]),
    fixed: painted(ball(0.08, k * (wide - 0.18), knob, 0.09, 1), '#ffe08a'),
  };
}
/** A gutter for marbles along x. Its floor goes from one height to another. */
function gutter(len: number, y0: number, y1: number): Geo {
  const wallAt = (z: number) => side([[-len / 2, 0], [len / 2, 0], [len / 2, y1 + 0.6], [-len / 2, y0 + 0.6]], 0.34, z);
  return merge([side([[-len / 2, 0], [len / 2, 0], [len / 2, y1], [-len / 2, y0]], 1.4, 0), wallAt(0.82), wallAt(-0.82)]);
}

const PLAIN = new Set(['pyramid', 'dome', 'cone2', 'tree', 'pine', 'palm', 'bush', 'rock', 'mushroom', 'cactus', 'pumpkin', 'heart', 'star', 'gift', 'cloud']);

function build(size: string): PartGeometry {
  const { w, d, h, base: id } = PART[size];
  if (size !== id && PLAIN.has(id)) return grown(size);
  const H = h / 2;
  const W = w - GAP, D = d - GAP;
  const wood = '#8f5a34';

  // Every plain brick and plate, whatever its size.
  if (/^[bp]\d\d$/.test(id)) return { tint: merge([softBox(W, H, D), ...studs(w, d, H)]) };

  switch (id) {
    case 'round': return { tint: merge([tube(0.48, H), ...studs(1, 1, H)]) };
    case 'drum': return { tint: merge([tube(0.98, H, 28), ...studs(2, 2, H)]) };
    case 'slope1':
    case 'slope2':
    case 'slope4':
      return { tint: profile([[-D / 2, 0], [D / 2, 0], [D / 2, 0.16], [-D / 2 + 0.16, H], [-D / 2, H]], w) };
    case 'ridge': return { tint: profile([[-D / 2, 0], [D / 2, 0], [D / 2, 0.16], [0.08, H], [-0.08, H], [-D / 2, 0.16]], w) };
    case 'cone1': return { tint: merge([lathe([[0, 0], [0.48, 0], [0.48, 0.1], [0.12, H - 0.06], [0, H]])]) };
    case 'cone2': return { tint: merge([lathe([[0, 0], [0.98, 0], [0.98, 0.12], [0.16, H - 0.08], [0, H]], 28)]) };
    case 'dome': return { tint: lathe([[0, 0], [0.98, 0], ...Array.from({ length: 8 }, (_, i): [number, number] => {
      const a = (i / 7) * (Math.PI / 2);
      return [0.98 * Math.cos(a), 0.05 + (H - 0.05) * Math.sin(a)];
    })], 28) };
    case 'door': {
      const open = W / 2 - 0.23, top = H - 0.26, wide = 2 * open - 0.12, tall = top - 0.1;
      // Wide doors have two leaves, so they never sweep across the whole room.
      const leaves = w < 4 ? [doorLeaf(wide, tall, 1, -open + 0.06, 0.36)]
        : [doorLeaf(wide / 2 - 0.02, tall, 1, -open + 0.06, 0.36), doorLeaf(wide / 2 - 0.02, tall, -1, open - 0.06, 0.36)];
      return { tint: merge([front(doorway(W, H, open, top), D), ...studs(w, 1, H)]), leaves };
    }
    case 'window':
    case 'tallwin': {
      const s = rect(-W / 2, 0, W / 2, H), x = W / 2 - 0.19, y = H - 0.14;
      s.holes.push(hole(-x, 0.16, x, y));
      return {
        tint: merge([front(s, D), ...bars(-x, x, 0.15, y, Math.ceil(w / 2), h <= 2 ? 0 : h <= 4 ? 1 : 2), ...studs(w, 1, H)]),
        fixed: painted(move(softBox(2 * x + 0.02, y - 0.14, 0.08, 0.01), 0, 0.15, 0), GLASS),
      };
    }
    case 'arch': {
      const s = new THREE.Shape(), r = w / 2 - 0.99, up = H - 1.28;
      s.moveTo(-W / 2, 0); s.lineTo(-r, 0); s.lineTo(-r, up);
      s.absellipse(0, up, r, 0.8, Math.PI, 0, true, 0);
      s.lineTo(r, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H);
      return { tint: merge([front(s, D), ...studs(w, 1, H)]) };
    }
    case 'fence': {
      const post = (x: number) => {
        const s = new THREE.Shape([[x - 0.16, 0], [x + 0.16, 0], [x + 0.16, H - 0.26], [x, H - 0.04], [x - 0.16, H - 0.26]].map(([a, b]) => new THREE.Vector2(a, b)));
        return front(s, 0.18);
      };
      const posts = Array.from({ length: w * 2 }, (_, i) => post(-W / 2 + 0.25 + i * 0.4933));
      return { tint: merge([softBox(W, 0.12, 0.6, 0.03), ...posts, ...[0.28, 0.56].map((k) => move(softBox(W, 0.13, 0.12, 0.03), 0, k * H, -0.12))]) };
    }
    case 'lamp':
    case 'lampoff': {
      const bulb = painted(move(softBox(0.66, 0.68, 0.66, 0.1), 0, 0.19, 0), id === 'lamp' ? '#ffe9a3' : '#8d8aa0');
      return {
        tint: merge([softBox(W, 0.2, D, 0.04), move(softBox(0.8, 0.12, 0.8, 0.04), 0, 0.86, 0), ...studs(1, 1, 0.98 - 0.02)]),
        ...(id === 'lamp' ? { glow: bulb } : { fixed: bulb }),
      };
    }
    case 'tree': return {
      tint: merge([ball(0.92, 0, 1.75, 0), ball(0.62, 0.36, 2.32, 0.1), ball(0.55, -0.42, 2.12, -0.2)]),
      fixed: painted(tube(0.24, 1.2, 10), wood),
    };
    case 'pine': return {
      tint: merge([
        move(lathe([[0, 0], [0.96, 0], [0.96, 0.1], [0.3, 0.95], [0, 0.95]], 14), 0, 0.55, 0),
        move(lathe([[0, 0], [0.76, 0], [0.76, 0.1], [0.22, 0.85], [0, 0.85]], 14), 0, 1.25, 0),
        move(lathe([[0, 0], [0.54, 0], [0.54, 0.1], [0, 1.08]], 14), 0, 1.86, 0),
      ]),
      fixed: painted(tube(0.22, 0.7, 10), wood),
    };
    case 'bush': return { tint: merge([ball(0.56, -0.36, 0.42, 0.2), ball(0.6, 0.32, 0.4, -0.16), ball(0.46, 0.38, 0.32, 0.46), ball(0.44, -0.4, 0.34, -0.48)]) };
    case 'flower': {
      const petals: Geo[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const g = new THREE.IcosahedronGeometry(0.19, 1);
        g.scale(1, 0.5, 1);
        petals.push(move(g, Math.cos(a) * 0.25, 0.8, Math.sin(a) * 0.25));
      }
      return { tint: merge(petals), fixed: mergePainted([painted(tube(0.06, 0.78, 6), '#3f9a4b'), painted(ball(0.17, 0, 0.84, 0, 1), '#fff2b8')]) };
    }
    case 'rock': {
      const a = new THREE.DodecahedronGeometry(0.8, 0); a.scale(1.1, 0.75, 1); a.translate(-0.08, 0.4, 0);
      const b = new THREE.DodecahedronGeometry(0.42, 0); b.translate(0.52, 0.26, 0.5);
      return { tint: merge([a, b]) };
    }
    case 'eye': {
      const f = D / 2;
      return {
        tint: merge([softBox(W, H, D), ...studs(1, 1, H)]),
        fixed: mergePainted([painted(disc(0.36, 0.06, f + 0.02, 0, 0.5), '#ffffff'), painted(disc(0.2, 0.06, f + 0.045, 0, 0.48), '#26263a'), painted(disc(0.07, 0.04, f + 0.075, 0.08, 0.57), '#ffffff')]),
      };
    }
    case 'wheel': return {
      tint: merge([disc(0.26, D + 0.04, 0, 0, 0.5), move(softBox(W, 0.14, D * 0.5, 0.03), 0, 0.86, 0)]),
      fixed: painted(merge([disc(0.5, D * 0.86, 0, 0, 0.5)]), '#34343f'),
    };
    case 'spring': return {
      tint: merge([softBox(W, 0.2, D, 0.05), move(tube(0.8, 0.14, 24), 0, 0.34, 0)]),
      fixed: painted(move(tube(0.52, 0.2, 16), 0, 0.18, 0), '#e8ebf2'),
    };
    case 'flag': {
      const s = new THREE.Shape([[0, 1.05], [0.98, 1.4], [0, 1.8]].map(([a, b]) => new THREE.Vector2(a, b)));
      return { tint: merge([softBox(0.7, 0.14, 0.7, 0.04), move(front(s, 0.1, 0.02), 0.04, 0, 0)]), fixed: painted(merge([tube(0.07, 1.9, 8), ball(0.11, 0, 1.92, 0, 1)]), '#f4f4f7') };
    }
    // ----- Bricks and plates -----
    case 'corner': return { tint: merge([slab([[-W / 2, D / 2], [-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, -0.01], [-0.01, -0.01], [-0.01, D / 2]], H), ...[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]].map(([x, z]) => move(stud(), x, H, z))]) };
    case 'pillar': { const r = w / 2; return { tint: merge([tube(r - 0.1, H), tube(r - 0.02, 0.24), move(tube(r - 0.02, 0.24), 0, H - 0.24, 0), ...studs(w, d, H)]) }; }
    case 'quarter': {
      const arc = Array.from({ length: 10 }, (_, i): [number, number] => {
        const t = (i / 9) * (Math.PI / 2);
        return [-W / 2 + W * Math.sin(t), -D / 2 + D * Math.cos(t)];
      });
      return { tint: merge([slab([[-W / 2, -D / 2], ...arc.reverse()], H), ...[[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]].map(([x, z]) => move(stud(), x, H, z))]) };
    }
    case 'dish': return { tint: merge([tube(0.98, H, 28), ...studs(2, 2, H)]) };
    case 'tile2':
    case 'tile4': return { tint: softBox(W, H, D, 0.07) };

    // ----- Roofs and curves -----
    case 'gentle': return { tint: profile([[-D / 2, 0], [D / 2, 0], [D / 2, 0.14], [-D / 2 + 0.2, H], [-D / 2, H]], w) };
    case 'steep': return { tint: profile([[-D / 2, 0], [D / 2, 0], [D / 2, 0.2], [-D / 2 + 0.3, H], [-D / 2, H]], w) };
    case 'inv': return { tint: merge([profile([[-D / 2, 0], [-D / 2 + 0.95, 0], [D / 2, H - 0.45], [D / 2, H], [-D / 2, H]], w), ...studs(w, d, H)]) };
    case 'curve2':
    case 'curve4': return { tint: profile([[-D / 2, 0], [D / 2, 0], ...Array.from({ length: 9 }, (_, i): [number, number] => {
      const t = (i / 8) * (Math.PI / 2);
      return [-D / 2 + D * Math.cos(t), 0.14 + (H - 0.14) * Math.sin(t)];
    })], w) };
    case 'pyramid': {
      const g = new THREE.CylinderGeometry(0.1, W / Math.SQRT2, H - 0.12, 4, 1).toNonIndexed();
      g.rotateY(Math.PI / 4);
      g.computeVertexNormals();
      return { tint: merge([softBox(W, 0.14, D, 0.04), move(g, 0, 0.12 + (H - 0.12) / 2, 0)]) };
    }

    // ----- Windows and doors -----
    case 'garage': {
      const open = W / 2 - 0.25, top = H - 0.26, n = Math.round(top / 0.3);
      const slats = Array.from({ length: n }, (_, i) => move(softBox(2 * open - 0.04, top / n - 0.03, 0.16, 0.03), 0, (i * top) / n - top, 0));
      return { tint: merge([front(doorway(W, H, open, top), D), ...studs(w, 1, H)]), leaves: [{ kind: 'roll', dir: 1, at: [0, top, 0], fixed: painted(merge(slats), '#e8ebf2') }] };
    }
    case 'porthole': {
      const s = rect(-W / 2, 0, W / 2, H), r = w / 2 - 0.3;
      const ring = new THREE.Path();
      ring.absarc(0, H / 2, r, 0, Math.PI * 2, true);
      s.holes.push(ring);
      return { tint: merge([front(s, D), ...studs(w, 1, H)]), fixed: painted(disc(r + 0.03, 0.1, 0, 0, H / 2), GLASS) };
    }
    case 'stairs': return { tint: merge(Array.from({ length: h }, (_, z) => move(softBox(W, (h - z) / 2, 1, 0.04), 0, 0, z + 0.5 - d / 2))) };
    case 'chimney': return { tint: merge([softBox(W - 0.2, H - 0.14, D - 0.2, 0.05), move(softBox(W, 0.2, D, 0.04), 0, H - 0.26, 0)]), fixed: painted(move(softBox(W - 0.42, 0.05, D - 0.42, 0.01), 0, H - 0.07, 0), '#34343f') };
    // ----- Wheels -----
    case 'wheel1': return {
      tint: merge([disc(0.2, D * 0.7, 0, 0, 0.42), move(softBox(0.6, 0.14, 0.6, 0.03), 0, 0.86, 0)]),
      fixed: painted(disc(0.42, D * 0.6, 0, 0, 0.42), TYRE),
    };
    case 'wheel3': {
      const tread = Array.from({ length: 14 }, (_, i) => {
        const g = softBox(0.3, 0.16, D * 0.94, 0.03);
        g.translate(0, 1.34, 0);
        g.rotateZ((i / 14) * Math.PI * 2);
        return move(g, 0, 1.5, 0);
      });
      return { tint: merge([disc(0.74, D * 0.92, 0, 0, 1.5), disc(0.2, D + 0.06, 0, 0, 1.5)]), fixed: painted(merge([disc(1.38, D * 0.84, 0, 0, 1.5), ...tread]), TYRE) };
    }
    case 'bikewheel': {
      const tyre = new THREE.TorusGeometry(1.36, 0.13, 10, 36), rim = new THREE.TorusGeometry(1.2, 0.05, 6, 36);
      const spokes = [0, 1, 2, 3, 4, 5].map((i) => {
        const g = new THREE.CylinderGeometry(0.025, 0.025, 2.4, 5);
        g.rotateZ((i / 6) * Math.PI);
        return move(g, 0, 1.5, 0);
      });
      return { tint: merge([move(tyre, 0, 1.5, 0), disc(0.17, 0.36, 0, 0, 1.5)]), fixed: painted(merge([move(rim, 0, 1.5, 0), ...spokes]), '#d5dae4') };
    }
    case 'axle': return {
      tint: merge([softBox(1.2, 0.3, 2, 0.05).translate(0, 0.68, 0), ...[-1.5, 1.5].map((z) => disc(0.26, 0.94, z, 0, 0.5)), ...[-0.5, 0.5].map((z) => move(stud(), 0, 0.96, z))]),
      fixed: painted(merge([...[-1.5, 1.5].map((z) => disc(0.5, 0.84, z, 0, 0.5)), disc(0.1, 3, 0, 0, 0.5)]), TYRE),
    };
    case 'track': {
      const s = new THREE.Shape();
      s.absarc(2.45, 0.5, 0.48, -Math.PI / 2, Math.PI / 2, false);
      s.absarc(-2.45, 0.5, 0.48, Math.PI / 2, Math.PI * 1.5, false);
      return { tint: merge([-2.3, -1.15, 0, 1.15, 2.3].map((x) => disc(0.27, D + 0.02, 0, x, 0.5))), fixed: painted(front(s, D * 0.92), TYRE) };
    }

    // ----- Vehicle parts: the front is +x -----
    case 'windscreen': return {
      tint: merge([softBox(W, 0.16, D, 0.04), move(softBox(0.98, 0.18, D, 0.04), -0.49, H - 0.18, 0), ...[-1, 1].map((k) => side([[-0.97, 0.1], [-0.8, 0.1], [-0.8, 1.85], [-0.97, 1.85]], 0.14, k * (D / 2 - 0.08))), ...[-1, 1].map((k) => side([[0.78, 0.1], [0.97, 0.1], [0.02, 1.9], [-0.16, 1.9]], 0.14, k * (D / 2 - 0.08)))]),
      fixed: painted(side([[-0.9, 0.14], [0.84, 0.14], [-0.08, 1.84], [-0.9, 1.84]], D - 0.2, 0), GLASS),
    };
    case 'cockpit': {
      const g = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      g.scale(1.4, 0.8, 0.9);
      return { tint: softBox(W, 0.2, D, 0.05), fixed: painted(move(g, 0, 0.18, 0), GLASS) };
    }
    case 'seat': return { tint: merge([softBox(W, 0.9, D, 0.12), move(softBox(0.6, 1.5, D, 0.14), -0.68, 0.45, 0)]) };
    case 'steer': {
      const ring = new THREE.TorusGeometry(0.3, 0.07, 8, 20);
      ring.rotateY(Math.PI / 2); ring.rotateZ(0.5); ring.translate(-0.08, 0.74, 0);
      const stem = tube(0.07, 0.8, 8); stem.rotateZ(0.4); stem.translate(0.2, 0, 0);
      return { tint: merge([softBox(0.7, 0.14, 0.7, 0.04), stem]), fixed: painted(ring, TYRE) };
    }
    case 'light': return {
      tint: merge([softBox(W, H, D), ...studs(1, 1, H), ring(0.36, 0.07, W / 2)]),
      glow: painted(lens(0.32, W / 2 + 0.02), '#fff3b8'),
    };
    case 'bumper': return {
      tint: merge([softBox(0.7, 0.42, D, 0.1).translate(-0.1, 0.06, 0), move(softBox(0.5, 0.46, D - 0.5, 0.06), -0.24, 0.5, 0)]),
      fixed: painted(merge([-0.9, -0.45, 0, 0.45, 0.9].map((z) => move(softBox(0.08, 0.32, 0.24, 0.02), 0.02, 0.57, z))), TYRE),
    };
    case 'siren': return { tint: lathe([[0, 0.2], [0.36, 0.2], [0.36, 0.6], [0.26, 0.84], [0, 0.92]]), fixed: painted(softBox(W, 0.22, D, 0.05), '#e8ebf2') };
    case 'exhaust': return { tint: merge([along(0.2, 1.9, 0, 0.5), along(0.3, 0.9, 0.2, 0.5)]), fixed: painted(along(0.15, 0.06, -0.96, 0.5), TYRE) };
    case 'nose': {
      const g = lathe([[0, 0], [0.98, 0], [0.96, 0.4], [0.82, 0.95], [0.55, 1.45], [0.25, 1.82], [0, 1.95]], 28);
      g.rotateZ(-Math.PI / 2);
      return { tint: move(g, -W / 2, 1, 0) };
    }
    case 'wingl':
    case 'wingr': {
      const k = id === 'wingl' ? 1 : -1;
      const pts: [number, number][] = [[-1.49, -2.99], [1.49, -2.99], [1.49, -2], [-0.3, 2.85], [-1.49, 2.99]];
      return { tint: merge([slab(pts.map(([x, z]): [number, number] => [x, z * k]), H), ...[-1, 0, 1].map((x) => move(stud(), x, H, -2.5 * k))]) };
    }
    case 'tail': return { tint: merge([softBox(W, 0.22, D, 0.05), side([[-1.45, 0.2], [1.3, 0.2], [-0.5, 1.96], [-1.45, 1.96]], 0.34, 0)]) };
    case 'jet': return {
      tint: merge([along(0.46, 2.3, 0.2, 0.5), along(0.34, 0.5, -1.12, 0.5)]),
      fixed: painted(merge([along(0.36, 0.08, 1.34, 0.5), along(0.27, 0.08, -1.38, 0.5)]), TYRE),
    };
    case 'prop': {
      const blades = [0, 1, 2].map((i) => {
        const g = softBox(0.12, 1.36, 0.34, 0.05);
        g.rotateY(0.35); g.translate(0, 0.08, 0); g.rotateX((i / 3) * Math.PI * 2);
        return move(g, 0.12, 1.5, 0);
      });
      const hub = lathe([[0, 0], [0.26, 0], [0.24, 0.3], [0, 0.62]]);
      hub.rotateZ(-Math.PI / 2);
      return { tint: merge(blades), fixed: painted(merge([move(hub, -0.1, 1.5, 0), along(0.12, 0.6, -0.2, 1.5)]), '#d5dae4') };
    }
    case 'rotor': return {
      tint: merge([move(softBox(6.9, 0.09, 0.5, 0.03), 0, 0.34, 0), move(softBox(0.5, 0.09, 6.9, 0.03), 0, 0.34, 0)]),
      fixed: painted(merge([tube(0.3, 0.3, 14), move(tube(0.2, 0.16, 12), 0, 0.34, 0)]), '#d5dae4'),
    };
    case 'frame': {
      // The tubes reach out to the middle of a bike wheel on each side.
      const tubes: Geo[] = [];
      for (const z of [-0.24, 0.24]) tubes.push(rod([-2.5, 1.5, z], [-0.6, 0.55, z], 0.07), rod([-2.5, 1.5, z], [-0.5, 2.5, z * 0.4], 0.07), rod([2.5, 1.5, z], [1.9, 3, z], 0.07));
      tubes.push(rod([-0.6, 0.55, 0], [-0.5, 2.95, 0], 0.1), rod([-0.5, 2.5, 0], [1.9, 2.75, 0], 0.1), rod([-0.6, 0.55, 0], [1.9, 2.6, 0], 0.1), rod([1.9, 2.95, -0.24], [1.9, 2.95, 0.24], 0.08));
      return { tint: merge(tubes), fixed: painted(merge([disc(0.3, 0.12, 0.3, -0.6, 0.55), rod([-0.6, 0.55, 0.4], [-0.3, 0.2, 0.4], 0.05), move(softBox(0.3, 0.08, 0.3, 0.02), -0.3, 0.16, 0.5), rod([-0.6, 0.55, -0.4], [-0.9, 0.9, -0.4], 0.05), move(softBox(0.3, 0.08, 0.3, 0.02), -0.9, 0.86, -0.5)]), TYRE) };
    }
    case 'saddle': return { tint: merge([move(softBox(0.95, 0.22, 0.6, 0.08), 0, 0.26, 0)]), fixed: painted(tube(0.1, 0.28, 10), '#d5dae4') };
    case 'bars': return {
      tint: merge([rod([-0.1, 0, 0], [0, 0.62, 0], 0.09), rod([0, 0.62, -0.5], [0, 0.62, 0.5], 0.07), rod([0, 0.62, -0.5], [-0.25, 0.8, -0.95], 0.07), rod([0, 0.62, 0.5], [-0.25, 0.8, 0.95], 0.07)]),
      fixed: painted(merge([-1, 1].map((k) => rod([-0.22, 0.79, k * 0.9], [-0.36, 0.86, k * 1.38], 0.11))), TYRE),
    };
    case 'scoop': return {
      tint: merge([side([[-0.95, 0.5], [-0.7, 0.15], [0.95, 0.02], [0.95, 0.16], [-0.6, 0.34], [-0.72, 0.6], [-0.6, 1.7], [-0.95, 1.75]], D, 0), ...[-1, 1].map((k) => side([[-0.8, 0.2], [0.8, 0.1], [-0.55, 1.6], [-0.8, 1.6]], 0.1, k * (D / 2 - 0.06)))]),
      fixed: painted(merge([-1.5, -0.5, 0.5, 1.5].map((z) => move(softBox(0.3, 0.12, 0.3, 0.03), 0.84, 0.02, z))), '#d5dae4'),
    };
    case 'sail': return {
      tint: side([[-1.3, 1.02], [1.9, 1.02], [-1.3, 4.5]], 0.12, 0),
      fixed: painted(merge([move(tube(0.13, 4.95, 10), -1.5, 0, 0), move(softBox(0.8, 0.16, 0.8, 0.04), -1.5, 0, 0), rod([-1.5, 0.92, 0], [1.95, 0.92, 0], 0.07)]), wood),
    };

    // ----- Plants and nature -----
    case 'bigtree': return {
      tint: merge([ball(1.55, 0, 3.55, 0), ball(1.05, 0.85, 3.2, 0.6), ball(1.05, -0.85, 3.25, -0.5), ball(0.95, -0.5, 3.1, 0.95), ball(0.9, 0.55, 3.2, -0.95), ball(0.8, 0.2, 4.3, 0.1)]),
      fixed: painted(merge([lathe([[0, 0], [0.72, 0], [0.46, 0.5], [0.4, 2.8], [0, 2.8]], 12), rod([0, 1.7, 0], [0.9, 2.7, 0.4], 0.16)]), wood),
    };
    case 'palm': {
      const leaves = Array.from({ length: 7 }, (_, i) => {
        const g = new THREE.SphereGeometry(1, 10, 6);
        g.scale(0.72, 0.07, 0.24); g.translate(0.66, 0, 0); g.rotateZ(i % 2 ? -0.5 : -0.12); g.rotateY((i / 7) * Math.PI * 2);
        return move(g, 0.12, 3.62, 0);
      });
      const trunk = [0, 1, 2, 3, 4, 5].map((i) => move(lathe([[0, 0], [0.2, 0], [0.27, 0.6], [0, 0.6]], 10), -0.12 + i * 0.045, i * 0.6, 0));
      return { tint: merge(leaves), fixed: mergePainted([painted(merge(trunk), '#a8713f'), painted(merge([ball(0.17, 0.3, 3.4, 0.16, 1), ball(0.17, 0, 3.38, -0.2, 1)]), '#6b4226')]) };
    }
    case 'hedge': return { tint: merge([softBox(W, 0.86, D * 0.86, 0.14), ...[-1.4, -0.5, 0.45, 1.4].map((x, i) => ball(0.42, x, 0.66, i % 2 ? 0.08 : -0.08, 1))]) };
    case 'sunflower': {
      const petals = Array.from({ length: 10 }, (_, i) => {
        const g = new THREE.IcosahedronGeometry(0.17, 1);
        g.scale(1.3, 0.75, 0.45); g.translate(0.31, 0, 0); g.rotateZ((i / 10) * Math.PI * 2); g.rotateX(-0.3);
        return move(g, 0, 1.52, 0.1);
      });
      const mid = disc(0.22, 0.14, 0); mid.rotateX(-0.3); mid.translate(0, 1.52, 0.14);
      const leaf = (k: number) => { const g = new THREE.IcosahedronGeometry(0.2, 1); g.scale(1.2, 0.3, 0.6); g.rotateZ(k * 0.5); return move(g, k * 0.24, 0.62 + k * 0.12, 0); };
      return { tint: merge(petals), fixed: mergePainted([painted(merge([tube(0.07, 1.5, 7), leaf(1), leaf(-1)]), '#3f9a4b'), painted(mid, '#6b4226')]) };
    }
    case 'grass': return { tint: merge([[0, 0, 0.5, 0], [0.24, 0.12, 0.36, -0.35], [-0.24, 0.08, 0.4, 0.35], [0.06, -0.24, 0.34, -0.15], [-0.1, 0.27, 0.3, 0.2]].map(([x, z, t, a]) => {
      const g = new THREE.ConeGeometry(0.11, t, 5); g.translate(0, t / 2, 0); g.rotateZ(a); return move(g, x, 0, z);
    })) };
    case 'mushroom': return {
      tint: lathe([[0, 0.42], [0.46, 0.42], [0.42, 0.66], [0.26, 0.88], [0, 0.96]]),
      fixed: painted(merge([lathe([[0, 0], [0.22, 0], [0.16, 0.44], [0, 0.44]], 12), ball(0.08, 0.2, 0.82, 0.18, 1), ball(0.07, -0.24, 0.8, 0.1, 1), ball(0.07, 0, 0.84, -0.26, 1), ball(0.06, -0.02, 0.72, 0.38, 1)]), '#fff6e6'),
    };
    case 'cactus': {
      const cap = (x: number, y: number, r: number, t: number) => merge([move(tube(r, t, 12), x, y, 0), ball(r, x, y + t - 0.03, 0, 1)]);
      return { tint: merge([cap(0, 0, 0.3, 1.6), cap(-0.68, 0.7, 0.19, 0.6), cap(0.68, 0.5, 0.19, 0.7), rod([-0.68, 0.74, 0], [0, 0.74, 0], 0.17), rod([0.68, 0.54, 0], [0, 0.54, 0], 0.17)]), fixed: painted(ball(0.15, 0, 1.88, 0.05, 1), '#ff7eb6') };
    }
    case 'pumpkin': return {
      tint: merge(Array.from({ length: 8 }, (_, i) => { const g = new THREE.SphereGeometry(0.46, 10, 8); g.scale(1, 0.92, 0.8); g.translate(0.46, 0, 0); g.rotateY((i / 8) * Math.PI * 2); return move(g, 0, 0.42, 0); })),
      fixed: painted(rod([0, 0.7, 0], [0.12, 0.98, 0.04], 0.09), '#4c8a3b'),
    };
    case 'log': return { tint: merge([along(0.46, 3.9, 0, 0.48), rod([0.6, 0.6, 0], [0.9, 0.98, 0.2], 0.12)]), fixed: painted(merge([along(0.36, 0.05, 1.96, 0.48), along(0.36, 0.05, -1.96, 0.48)]), '#f0cf9a') };

    // ----- Furniture -----
    case 'bed': return {
      tint: merge([move(softBox(1.9, 0.34, 2.9, 0.12), 0, 0.62, 0.45), move(softBox(W, 1.4, 0.2, 0.06), 0, 0, -D / 2 + 0.1)]),
      fixed: mergePainted([painted(merge([move(softBox(W, 0.42, D, 0.06), 0, 0.12, 0), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => move(softBox(0.22, 0.2, 0.22, 0.03), x * 0.84, 0, z * 1.8)))]), '#b98252'), painted(move(softBox(1.84, 0.26, 3.6, 0.1), 0, 0.5, 0.08), '#fffaf0'), painted(move(softBox(1.4, 0.28, 0.72, 0.12), 0, 0.72, -1.38), '#ffffff')]),
    };
    case 'table': return { tint: move(softBox(W, 0.2, D, 0.06), 0, 0.8, 0), fixed: painted(merge([-1, 1].flatMap((x) => [-1, 1].map((z) => move(softBox(0.24, 0.82, 0.24, 0.04), x * 1.76, 0, z * 0.76)))), '#b98252') };
    case 'chair': return { tint: merge([move(softBox(0.86, 0.16, 0.86, 0.04), 0, 0.62, 0), move(softBox(0.86, 0.72, 0.14, 0.04), 0, 0.76, -0.36)]), fixed: painted(merge([-1, 1].flatMap((x) => [-1, 1].map((z) => move(softBox(0.14, 0.64, 0.14, 0.02), x * 0.34, 0, z * 0.34)))), '#b98252') };
    case 'sofa': return {
      tint: merge([move(softBox(W, 0.6, D, 0.1), 0, 0.08, 0), move(softBox(W, 0.86, 0.5, 0.14), 0, 0.6, -0.72), ...[-1, 1].map((x) => move(softBox(0.44, 0.5, 1.7, 0.12), x * 1.75, 0.62, 0.1))]),
      fixed: painted(merge([-1, 1].map((x) => move(softBox(1.44, 0.24, 1.3, 0.09), x * 0.75, 0.66, 0.26))), '#fff3df'),
    };
    case 'cupboard': return { tint: softBox(W, H, D, 0.06), fixed: mergePainted([painted(merge([-1, 1].map((x) => move(softBox(0.84, H - 0.34, 0.07, 0.02), x * 0.46, 0.17, D / 2))), '#fff6e6'), painted(merge([-1, 1].map((x) => ball(0.08, x * 0.16, H * 0.5, D / 2 + 0.09, 1))), '#e0a33a')]) };
    case 'cooker': return {
      tint: merge([softBox(W, 1.0, D, 0.05), move(softBox(W, 0.44, 0.14, 0.04), 0, 0.98, -0.41)]),
      fixed: mergePainted([painted(merge([move(softBox(1.4, 0.5, 0.06, 0.02), 0, 0.14, D / 2), ...[-1, 1].map((x) => move(tube(0.3, 0.06, 16), x * 0.45, 0.99, 0.06))]), '#34343f'), painted(merge([...[-0.6, -0.2, 0.2, 0.6].map((x) => disc(0.08, 0.08, D / 2 + 0.02, x, 0.82)), move(softBox(1.2, 0.07, 0.1, 0.02), 0, 0.66, D / 2 + 0.05)]), '#e8ebf2')]),
    };
    case 'bath': return {
      tint: merge([move(softBox(W, 0.22, D, 0.08), 0, 0, 0), ...[-1, 1].map((z) => move(softBox(W, 0.86, 0.24, 0.08), 0, 0.12, z * 0.86)), ...[-1, 1].map((x) => move(softBox(0.24, 0.86, D, 0.08), x * 1.86, 0.12, 0))]),
      fixed: mergePainted([painted(move(softBox(3.5, 0.5, 1.5, 0.04), 0, 0.2, 0), '#8fdcff'), painted(merge([[-1, 0.2, 0.2], [-0.6, -0.3, 0.26], [-0.2, 0.3, 0.18], [0.3, -0.1, 0.24], [-1.3, -0.2, 0.17]].map(([x, z, r]) => ball(r, x, 0.72, z, 1))), '#ffffff'), painted(merge([rod([1.8, 0.9, 0], [1.8, 1.0, 0], 0.09), rod([1.8, 0.98, 0], [1.4, 0.98, 0], 0.07)]), '#c4cbd8')]),
    };
    case 'tv': return {
      tint: merge([move(softBox(W, 1.12, 0.24, 0.06), 0, 0.34, 0), softBox(1.0, 0.1, 0.7, 0.03), softBox(0.24, 0.4, 0.2, 0.03)]),
      fixed: mergePainted([painted(move(softBox(1.74, 0.88, 0.05, 0.01), 0, 0.46, 0.12), '#6fd0ff'), painted(ball(0.17, 0.5, 1.08, 0.1, 1).scale(1, 1, 1), '#ffd84a'), painted(move(softBox(1.74, 0.26, 0.06, 0.01), 0, 0.46, 0.125), '#6cc65a')]),
    };
    case 'rug': return { tint: softBox(W, 0.12, D, 0.04), fixed: painted(merge([move(tube(1.3, 0.05, 28), 0, 0.1, 0), ...[-1, 1].map((x) => move(softBox(0.16, 0.05, D - 0.3, 0.01), x * 1.7, 0.1, 0))]), '#fff3df') };

    // ----- Marble run. A track's floor is 0.4 high, and a slide starts one brick higher. -----
    case 'mtrack': return { tint: gutter(W, 0.4, 0.4) };
    case 'mslide': return { tint: gutter(W, 1.4, 0.4) };
    case 'mbend': {
      const arc = Array.from({ length: 11 }, (_, i): [number, number] => { const a = (i / 10) * (Math.PI / 2); return [-1 + 1.62 * Math.sin(a), 1 - 1.62 * Math.cos(a)]; });
      const post = Array.from({ length: 7 }, (_, i): [number, number] => { const a = (i / 6) * (Math.PI / 2); return [-1 + 0.36 * Math.sin(a), 1 - 0.36 * Math.cos(a)]; });
      return { tint: merge([softBox(W, 0.4, D, 0.04), slab([...arc, [0.99, 0.99], [0.99, -0.99], [-0.99, -0.99]], 1), slab([[-0.99, 0.99], ...post], 1)]) };
    }
    case 'mstart': return {
      tint: merge([softBox(W, 1.4, D, 0.05), ...[-1, 1].map((z) => move(softBox(W, 1.2, 0.34, 0.04), 0, 1.36, z * 0.82)), move(softBox(0.34, 1.2, D, 0.04), -0.82, 1.36, 0), move(softBox(W, 0.2, D, 0.05), 0, 2.4, 0), move(lathe([[0.45, 0], [0.55, 0], [0.92, 0.4], [0.8, 0.4], [0.45, 0]]), 0, 2.56, 0)]),
      fixed: mergePainted([painted(ball(0.32, -0.1, 1.76, 0, 2), '#ffcb1f'), painted(merge([move(tube(0.45, 0.05, 16), 0, 2.58, 0)]), '#34343f')]),
    };
    case 'mbell': return {
      tint: merge([softBox(W, 0.4, D, 0.04), ...[-1, 1].map((z) => move(softBox(0.36, 1.9, 0.26, 0.04), 0.3, 0, z * 0.86)), move(softBox(0.36, 0.22, D, 0.04), 0.3, 1.76, 0), move(softBox(0.24, 1, D, 0.04), 0.87, 0, 0)]),
      fixed: painted(merge([move(lathe([[0, 0.62], [0.16, 0.6], [0.26, 0.4], [0.34, 0.12], [0.46, 0], [0, 0]], 18), 0.3, 1.1, 0), ball(0.1, 0.3, 1.06, 0, 1)]), '#ffcb1f'),
    };

    // ----- Faces, friends and surprises -----
    case 'music': case 'music4': {
      // A flat tile with a white note on top.
      const note = (x: number) => [
        move(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 16).scale(1.2, 1, 0.9), x - 0.16, H, 0.42),
        move(softBox(0.1, 0.05, 1.05, 0.01), x + 0.11, H - 0.025, -0.08),
        move(softBox(0.46, 0.05, 0.2, 0.01), x + 0.29, H - 0.025, -0.52),
      ];
      return { tint: softBox(W, H, D), fixed: painted(merge(id === 'music' ? note(0) : [...note(-1), ...note(1)]), '#ffffff') };
    }
    case 'smile': {
      const mouth = new THREE.TorusGeometry(0.42, 0.075, 8, 18, Math.PI);
      mouth.rotateZ(Math.PI);
      return { tint: merge([softBox(W, H, D), ...studs(2, 1, H)]), fixed: painted(merge([move(mouth, 0, 0.72, D / 2), ball(0.09, -0.42, 0.72, D / 2, 1), ball(0.09, 0.42, 0.72, D / 2, 1)]), '#26263a') };
    }
    case 'friend': {
      // A small cousin of Nub.
      return {
        tint: merge([softBox(0.72, 1.02, 0.6, 0.13).translate(0, 0.16, 0), ...[-1, 1].map((k) => move(softBox(0.14, 0.32, 0.2, 0.05), k * 0.42, 0.42, 0)), move(stud().scale(0.8, 1, 0.8), 0, 1.17, 0)]),
        fixed: mergePainted([painted(merge([-1, 1].map((k) => disc(0.13, 0.05, 0.31, k * 0.16, 0.84))), '#ffffff'), painted(merge([...[-1, 1].map((k) => disc(0.07, 0.05, 0.34, k * 0.16, 0.83)), ...[-1, 1].map((k) => move(softBox(0.26, 0.18, 0.36, 0.05), k * 0.18, 0, 0.03)), disc(0.08, 0.04, 0.31, 0, 0.6)]), '#26263a')]),
      };
    }
    case 'pup': return {
      tint: merge([move(softBox(1.1, 0.5, 0.56, 0.12), -0.22, 0.34, 0), move(softBox(0.66, 0.62, 0.64, 0.14), 0.52, 0.68, 0), ...[[-0.6, -0.17], [-0.6, 0.17], [0.16, -0.17], [0.16, 0.17]].map(([x, z]) => move(softBox(0.2, 0.42, 0.2, 0.05), x, 0, z)), rod([-0.74, 0.72, 0], [-0.94, 1.06, 0], 0.08)]),
      fixed: mergePainted([painted(merge([...[-1, 1].map((k) => move(softBox(0.24, 0.46, 0.12, 0.05), 0.42, 0.8, k * 0.36)), ball(0.09, 0.9, 0.98, 0, 1), ...[-1, 1].map((k) => ball(0.06, 0.84, 1.13, k * 0.17, 1))]), '#4a3325'), painted(move(softBox(0.14, 0.24, 0.4, 0.05), 0.82, 0.74, 0), '#fff3df')]),
    };
    case 'heart': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.2);
      s.bezierCurveTo(-0.3, 0.55, -0.96, 0.85, -0.96, 1.35);
      s.bezierCurveTo(-0.96, 1.98, -0.2, 2.02, 0, 1.55);
      s.bezierCurveTo(0.2, 2.02, 0.96, 1.98, 0.96, 1.35);
      s.bezierCurveTo(0.96, 0.85, 0.3, 0.55, 0, 0.2);
      return { tint: merge([softBox(0.9, 0.26, D * 0.8, 0.06), front(s, 0.6, 0.1)]) };
    }
    case 'star': {
      const s = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
        const r = i % 2 ? 0.46 : 0.98, t = (i / 10) * Math.PI * 2 + Math.PI / 2;
        return new THREE.Vector2(Math.cos(t) * r, 1.02 + Math.sin(t) * r);
      }));
      return { tint: merge([softBox(0.9, 0.26, D * 0.8, 0.06), move(tube(0.1, 0.6, 8), 0, 0, 0), front(s, 0.5, 0.07)]) };
    }
    case 'gift': {
      const loop = (k: number) => { const g = new THREE.TorusGeometry(0.24, 0.08, 8, 16); g.scale(1.3, 1, 1); g.rotateZ(k * 0.5); return move(g, k * 0.3, 1.7, 0); };
      return { tint: merge([softBox(1.8, 1.2, 1.8, 0.06), move(softBox(W, 0.36, D, 0.05), 0, 1.1, 0)]), fixed: painted(merge([softBox(0.34, 1.49, 2.02, 0.02), softBox(2.02, 1.49, 0.34, 0.02), loop(1), loop(-1)]), '#fff6e6') };
    }
    case 'cloud': return { tint: merge([move(softBox(3.7, 0.7, 1.7, 0.24), 0, 0.08, 0), move(softBox(1.9, 0.8, 1.4, 0.24), -0.4, 0.62, 0), move(softBox(1.1, 0.6, 1.2, 0.2), 1, 0.5, 0.1)]) };
  }
  throw new Error(`No shape for ${id}`);
}

const cache = new Map<string, PartGeometry>();
export function geometryOf(id: string): PartGeometry {
  // Lying on its side is a matter of where it is drawn. The shape is the same.
  id = flat(id);
  let g = cache.get(id);
  if (!g) cache.set(id, (g = build(id)));
  return g;
}
