import * as THREE from 'three';
import { COLORS, PART } from '../core/parts';
import { LEAN, footprint, type Brick, type Loose } from '../core/grid';
import { geometryOf, leafMatrix, type Leaf } from './geometry';

export const COLOR3 = COLORS.map((c) => new THREE.Color(c.hex));

export const MAT = {
  tint: new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0 }),
  fixed: new THREE.MeshStandardMaterial({ roughness: 0.42, vertexColors: true }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};
type Layer = keyof typeof MAT;
const LAYERS: Layer[] = ['tint', 'fixed', 'glow'];
interface Sheet { layer: Layer; geo: THREE.BufferGeometry; leaf?: Leaf }
/** Everything there is to draw for a piece, moving doors included. */
function sheetsOf(p: string): Sheet[] {
  const geo = geometryOf(p), out: Sheet[] = [];
  for (const layer of LAYERS) if (geo[layer]) out.push({ layer, geo: geo[layer] });
  for (const leaf of geo.leaves ?? []) for (const layer of ['tint', 'fixed'] as const) if (leaf[layer]) out.push({ layer, geo: leaf[layer], leaf });
  return out;
}
/** Doors stand open while building, so it is easy to see that they are doors. */
const ajar = (p: string) => (PART[p].tip ? 0 : 0.75);

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
const q = new THREE.Quaternion();
const v = new THREE.Vector3();

/** Middle of the underside of a piece, in world units. */
export function basePoint(b: Loose, out = new THREE.Vector3()): THREE.Vector3 {
  const [w, d] = footprint(PART[b.p], b.r);
  return out.set(b.x + w / 2, b.y / 2, b.z + d / 2);
}
export function matrixOf(b: Loose, out = new THREE.Matrix4(), lift = 0, scale = ONE): THREE.Matrix4 {
  basePoint(b, v).y += lift;
  out.compose(v, q.setFromAxisAngle(UP, (b.r * Math.PI) / 2), scale);
  return PART[b.p].tip ? out.multiply(tiltOf(b.p)) : out;
}
const tilts = new Map<string, THREE.Matrix4>();
/** Lays a piece on its side, so that it stands on the middle of its space again with its underside against the edge. */
export function tiltOf(id: string): THREE.Matrix4 {
  let m = tilts.get(id);
  if (m) return m;
  const p = PART[id], L = LEAN[p.tip];
  const [x, y, z] = [[0, 0, 0], [0, p.h / 4, -p.d / 2], [0, p.h / 2, 0], [0, p.h / 4, p.d / 2], [p.w / 2, p.h / 4, 0], [-p.w / 2, p.h / 4, 0]][p.tip];
  m = new THREE.Matrix4().set(L[0][0], L[0][1], L[0][2], x, L[1][0], L[1][1], L[1][2], y, L[2][0], L[2][1], L[2][2], z, 0, 0, 0, 1);
  tilts.set(id, m);
  return m;
}

interface Batch {
  meshes: THREE.InstancedMesh[];
  ids: number[];
  cap: number;
}

/** Draws thousands of pieces with one draw call per shape and layer. */
export class BrickView {
  group = new THREE.Group();
  private batches = new Map<string, Batch>();
  private slot = new Map<number, { p: string; i: number }>();
  private snaps = new Map<number, { b: Brick; t: number }>();
  /** Set whenever something moved, so shadows are only redrawn when needed. */
  dirty = true;

  private batch(p: string, need: number): Batch {
    let s = this.batches.get(p);
    if (s && s.cap >= need) return s;
    const cap = s ? s.cap * 2 : 32;
    const meshes = sheetsOf(p).map(({ layer: l, geo, leaf }) => {
      const m = new THREE.InstancedMesh(geo, MAT[l], cap);
      m.userData.leaf = leaf;
      m.castShadow = l !== 'glow';
      m.receiveShadow = l !== 'glow';
      m.frustumCulled = false;
      m.count = 0;
      if (l === 'tint') m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      return m;
    });
    if (s) {
      s.meshes.forEach((old, k) => {
        meshes[k].instanceMatrix.array.set(old.instanceMatrix.array);
        if (old.instanceColor) meshes[k].instanceColor!.array.set(old.instanceColor.array);
        meshes[k].count = old.count;
        this.group.remove(old);
        old.dispose();
      });
      s.meshes = meshes;
      s.cap = cap;
    } else this.batches.set(p, (s = { meshes, ids: [], cap }));
    for (const m of meshes) this.group.add(m);
    return s;
  }

  add(b: Brick, snap = false) {
    if (this.slot.has(b.id)) this.remove(b.id);
    const known = this.batches.get(b.p);
    const s = this.batch(b.p, (known?.ids.length ?? 0) + 1);
    const i = s.ids.length;
    s.ids.push(b.id);
    this.slot.set(b.id, { p: b.p, i });
    for (const m of s.meshes) {
      m.count = s.ids.length;
      if (m.instanceColor) { m.setColorAt(i, COLOR3[b.c]); m.instanceColor.needsUpdate = true; }
    }
    this.pose(b.id, matrixOf(b));
    if (snap) this.snaps.set(b.id, { b, t: 0 });
  }

  pose(id: number, m: THREE.Matrix4) {
    const s = this.slot.get(id);
    if (!s) return;
    for (const mesh of this.batches.get(s.p)!.meshes) {
      const leaf = mesh.userData.leaf as Leaf | undefined;
      mesh.setMatrixAt(s.i, leaf ? this.tmp.multiplyMatrices(m, leafMatrix(leaf, this.doors.get(id) ?? ajar(s.p), this.tmp2)) : m);
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.dirty = true;
  }
  /** How far each door is open, from 0 to 1. Doors that are not listed stand ajar. */
  doors = new Map<number, number>();
  private tmp = new THREE.Matrix4();
  private tmp2 = new THREE.Matrix4();

  remove(id: number) {
    const s = this.slot.get(id);
    if (!s) return;
    const b = this.batches.get(s.p)!;
    const last = b.ids.length - 1;
    if (s.i !== last) {
      const m = new THREE.Matrix4(), c = new THREE.Color();
      for (const mesh of b.meshes) {
        mesh.getMatrixAt(last, m);
        mesh.setMatrixAt(s.i, m);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) { mesh.getColorAt(last, c); mesh.setColorAt(s.i, c); mesh.instanceColor.needsUpdate = true; }
      }
      b.ids[s.i] = b.ids[last];
      this.slot.get(b.ids[s.i])!.i = s.i;
    }
    b.ids.pop();
    for (const mesh of b.meshes) mesh.count = b.ids.length;
    this.slot.delete(id);
    this.snaps.delete(id);
    this.dirty = true;
  }

  show(bricks: Iterable<Brick>) {
    for (const s of this.batches.values()) { s.ids = []; for (const m of s.meshes) m.count = 0; }
    this.slot.clear();
    this.snaps.clear();
    for (const b of bricks) this.add(b);
    this.dirty = true;
  }

  /** Play the little drop-and-squash that makes a snap feel good. */
  update(dt: number) {
    if (!this.snaps.size) return;
    const m = new THREE.Matrix4(), scale = new THREE.Vector3();
    for (const [id, s] of this.snaps) {
      s.t += dt / 0.24;
      if (s.t >= 1) { this.pose(id, matrixOf(s.b, m)); this.snaps.delete(id); continue; }
      const fall = Math.max(0, 1 - s.t / 0.4);
      const squash = s.t < 0.4 ? 0 : Math.sin(((s.t - 0.4) / 0.6) * Math.PI) * 0.14;
      scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      this.pose(id, matrixOf(s.b, m, fall * fall * 1.1, scale));
    }
  }
}

/** Plain meshes for a few pieces: used for the see-through preview and for pictures. */
export function looseMeshes(items: Loose[], mats?: Partial<Record<Layer, (c: number) => THREE.Material>>): THREE.Group {
  const g = new THREE.Group();
  for (const b of items) {
    for (const { layer: l, geo, leaf } of sheetsOf(b.p)) {
      const mesh = new THREE.Mesh(geo, mats?.[l]?.(b.c) ?? (l === 'tint' ? solid(b.c) : MAT[l]));
      mesh.matrixAutoUpdate = false;
      matrixOf(b, mesh.matrix);
      if (leaf) mesh.matrix.multiply(leafMatrix(leaf, ajar(b.p)));
      g.add(mesh);
    }
  }
  return g;
}
const solids: THREE.MeshStandardMaterial[] = [];
export function solid(c: number): THREE.MeshStandardMaterial {
  return (solids[c] ??= (() => { const m = MAT.tint.clone(); m.color.copy(COLOR3[c]); return m; })());
}
