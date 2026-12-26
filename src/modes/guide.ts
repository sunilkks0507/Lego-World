import * as THREE from 'three';
import { SIZE, World, boundsOf, footprint, type Loose } from '../core/grid';
import { MODEL, stepsOf, type Model } from '../core/models';
import { PART } from '../core/parts';
import { COLOR3, basePoint, looseMeshes } from '../render/bricks';
import type { Game } from '../game';

interface Target { b: Loose; mesh: THREE.Group; mats: THREE.MeshStandardMaterial[]; box: THREE.Box3; frame: THREE.LineSegments }

const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
const gold = new THREE.LineBasicMaterial({ color: '#ff8a00', depthTest: false, transparent: true });
export const kindOf = (b: Loose) => `${b.p}|${b.c}`;

/** Guided builds: pick the right piece, then tap where it glows. */
export class GuideMode {
  model!: Model;
  steps: Loose[][] = [];
  step = 0;
  held = '';
  done = 0;
  finished = false;
  private world = new World();
  private targets: Target[] = [];
  private spin = 0;

  /** The glowing spots, kept together so the close-up can hide them. */
  private spots = new THREE.Group();

  constructor(private g: Game) { g.stage.scene.add(this.spots); }

  /** See the finished model up close. */
  look() { if (!this.finished) this.g.viewer.look(this.model, [this.g.view.group, this.spots]); }

  start(id: string) {
    this.model = MODEL[id];
    const { w, d } = boundsOf(this.model.bricks);
    const ox = Math.round((SIZE - w) / 2), oz = Math.round((SIZE - d) / 2);
    this.steps = stepsOf(this.model).map((s) => s.map((b) => ({ ...b, x: b.x + ox, z: b.z + oz })));
    this.step = this.done = 0;
    this.finished = false;
    this.spin = 0;
    this.world.clear();
    this.g.view.show([]);
    this.g.stage.setLamps([]);
    const rig = this.g.rig;
    rig.target.set(ox + w / 2, 0.8, oz + d / 2);
    rig.yaw = 0.55; rig.pitch = 0.6;
    rig.dist = 8 + Math.max(w, d) * 1.6;
    this.show();
  }
  exit() { this.g.viewer.back(); this.clearTargets(); }

  get total() { return this.model.bricks.length; }
  /** What is still needed in this step, grouped by piece and colour. */
  needs(): { kind: string; b: Loose; n: number }[] {
    const map = new Map<string, { kind: string; b: Loose; n: number }>();
    for (const t of this.targets) {
      const k = kindOf(t.b), e = map.get(k);
      if (e) e.n++; else map.set(k, { kind: k, b: t.b, n: 1 });
    }
    return [...map.values()];
  }

  private clearTargets() {
    for (const t of this.targets) this.drop(t);
    this.targets = [];
  }
  private drop(t: Target) { this.spots.remove(t.mesh, t.frame); for (const m of t.mats) m.dispose(); }

  private show() {
    this.clearTargets();
    for (const b of this.steps[this.step]) {
      const tint = new THREE.MeshStandardMaterial({ color: COLOR3[b.c], emissive: COLOR3[b.c], emissiveIntensity: 0.3, transparent: true, depthTest: false });
      const fixed = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthTest: false });
      const mesh = looseMeshes([b], { tint: () => tint, fixed: () => fixed, glow: () => fixed });
      mesh.renderOrder = 2;
      const [w, d] = footprint(PART[b.p], b.r);
      const box = new THREE.Box3(new THREE.Vector3(b.x, b.y / 2, b.z), new THREE.Vector3(b.x + w, (b.y + PART[b.p].h) / 2 + 0.1, b.z + d));
      // An outline too, so a white piece still shows up against white walls.
      const frame = new THREE.LineSegments(edges, gold);
      box.getCenter(frame.position);
      box.getSize(frame.scale);
      frame.renderOrder = 3;
      this.spots.add(mesh, frame);
      this.targets.push({ b, mesh, mats: [tint, fixed], box, frame });
    }
    this.held = kindOf(this.targets[0].b);
    this.g.rig.target.y = 0.8 + this.steps[this.step][0].y * 0.36;
    this.g.ui.guide();
  }

  pick(kind: string) { this.held = kind; this.g.audio.play('tap'); this.g.ui.guide(); }

  tap(x: number, y: number) {
    if (this.finished) return;
    const ray = this.g.rayAt(x, y);
    const p = new THREE.Vector3();
    let best: Target | undefined, score = Infinity;
    // A direct touch wins. Otherwise a near miss still counts, because small fingers wobble.
    for (const t of this.targets) {
      const right = kindOf(t.b) === this.held ? 0 : 0.5;
      if (ray.ray.intersectBox(t.box, p)) {
        const s = p.distanceTo(ray.ray.origin) / 1000 + right;
        if (s < score) { score = s; best = t; }
        continue;
      }
      const s = this.g.screenOf(t.box.getCenter(p));
      const px = Math.hypot(s.x - x, s.y - y);
      if (px < 70 && 1 + px / 100 + right < score) { score = 1 + px / 100 + right; best = t; }
    }
    if (!best) return;
    if (kindOf(best.b) !== this.held) {
      this.g.audio.play('no');
      this.g.ui.wiggle(kindOf(best.b));
      return;
    }
    this.place(best);
  }

  private place(t: Target) {
    const b = this.world.add(t.b);
    this.g.view.add(b, true);
    this.g.audio.play('snap', 0.9 + (this.done / this.total) * 0.7);
    this.g.bits.burst(basePoint(b), [COLOR3[b.c]], 5, 3);
    this.drop(t);
    this.targets.splice(this.targets.indexOf(t), 1);
    this.done++;
    if (!this.targets.length) {
      if (++this.step >= this.steps.length) return this.finish();
      this.show();
      return;
    }
    if (!this.targets.some((o) => kindOf(o.b) === this.held)) this.held = kindOf(this.targets[0].b);
    this.g.ui.guide();
  }

  private finish() {
    this.finished = true;
    const first = !this.g.save.models.includes(this.model.id);
    if (first) this.g.save.models.push(this.model.id);
    this.g.saveSoon();
    this.g.celebrate();
    this.g.stage.setLamps([...this.world.bricks.values()].filter((b) => b.p === 'lamp').map((b) => basePoint(b)));
    this.g.rig.target.y = 1 + this.steps[this.steps.length - 1][0].y * 0.2;
    this.g.ui.guide();
    setTimeout(() => { if (this.g.mode === 'guide' && this.finished) this.g.ui.win(this.model, first); }, 1700);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key === 'Enter' || e.key === ' ') {
      const t = this.targets.find((o) => kindOf(o.b) === this.held);
      if (t && !this.finished) this.place(t);
      return true;
    }
    const n = Number(e.key);
    const need = this.needs()[n - 1];
    if (need) { this.pick(need.kind); return true; }
    return false;
  }

  update(t: number, dt: number) {
    const pulse = 0.5 + Math.sin(t * 5) * 0.22;
    for (const o of this.targets) {
      const right = kindOf(o.b) === this.held;
      o.frame.visible = right;
      for (const m of o.mats) m.opacity = right ? pulse : 0.12;
    }
    if (this.finished && !this.g.bits.still) { this.spin += dt; this.g.rig.yaw += dt * Math.max(0.4, 2.4 - this.spin); }
  }
}
