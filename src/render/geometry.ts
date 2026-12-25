import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PART } from '../core/parts';

/**
 * Pieces are drawn in up to three layers: `tint` takes the colour the child picked,
 * `fixed` keeps its own colours (trunks, glass, tyres), and `glow` ignores shading (lamps).
 */
export interface PartGeometry {
  tint: THREE.BufferGeometry;
  fixed?: THREE.BufferGeometry;
  glow?: THREE.BufferGeometry;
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

function build(id: string): PartGeometry {
  const { w, d, h } = PART[id];
  const H = h / 2;
  const W = w - GAP, D = d - GAP;
  const wood = '#8f5a34';

  if (/^[bp]\d/.test(id)) return { tint: merge([softBox(W, H, D), ...studs(w, d, H)]) };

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
      const s = rect(-W / 2, 0, W / 2, H);
      s.holes.push(hole(-0.72, 0.02, 0.72, 1.74));
      // The leaf stands open, because Nub can walk through.
      const leaf = softBox(1.3, 1.62, 0.1, 0.03);
      leaf.translate(0.65, 0.06, 0);
      leaf.rotateY(-1.9);
      leaf.translate(-0.7, 0, 0.36);
      const knob = ball(0.08, 1.12, 0.85, 0.09, 1);
      knob.rotateY(-1.9);
      knob.translate(-0.7, 0, 0.36);
      return { tint: merge([front(s, D), leaf, ...studs(2, 1, H)]), fixed: painted(knob, '#ffe08a') };
    }
    case 'window': {
      const s = rect(-W / 2, 0, W / 2, H);
      s.holes.push(hole(-0.8, 0.16, 0.8, 0.86));
      return {
        tint: merge([front(s, D), move(softBox(0.09, 0.72, 0.3, 0.02), 0, 0.15, 0), ...studs(2, 1, H)]),
        fixed: painted(move(softBox(1.62, 0.72, 0.08, 0.01), 0, 0.15, 0), '#bfe8ff'),
      };
    }
    case 'arch': {
      const s = new THREE.Shape();
      s.moveTo(-W / 2, 0); s.lineTo(-1.01, 0); s.lineTo(-1.01, 0.72);
      s.absellipse(0, 0.72, 1.01, 0.8, Math.PI, 0, true, 0);
      s.lineTo(1.01, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H); s.lineTo(-W / 2, H);
      return { tint: merge([front(s, D), ...studs(4, 1, H)]) };
    }
    case 'fence': {
      const post = (x: number) => {
        const s = rect(x - 0.16, 0, x + 0.16, 0.72);
        s.setFromPoints([[x - 0.16, 0], [x + 0.16, 0], [x + 0.16, 0.74], [x, 0.96], [x - 0.16, 0.74]].map(([a, b]) => new THREE.Vector2(a, b)));
        return front(s, 0.18);
      };
      return { tint: merge([softBox(W, 0.12, 0.6, 0.03), post(-0.72), post(-0.24), post(0.24), post(0.72), move(softBox(W, 0.13, 0.12, 0.03), 0, 0.28, -0.12), move(softBox(W, 0.13, 0.12, 0.03), 0, 0.56, -0.12)]) };
    }
    case 'lamp':
      return {
        tint: merge([softBox(W, 0.2, D, 0.04), move(softBox(0.8, 0.12, 0.8, 0.04), 0, 0.86, 0), ...studs(1, 1, 0.98 - 0.02)]),
        glow: painted(move(softBox(0.66, 0.68, 0.66, 0.1), 0, 0.19, 0), '#ffe9a3'),
      };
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
  }
  throw new Error(`No shape for ${id}`);
}

const cache = new Map<string, PartGeometry>();
export function geometryOf(id: string): PartGeometry {
  let g = cache.get(id);
  if (!g) cache.set(id, (g = build(id)));
  return g;
}
