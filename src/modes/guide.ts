import * as THREE from 'three';
import { SIZE, World, boundsOf, footprint, type Loose } from '../core/grid';
import { MODEL, stepsOf, type Model } from '../core/models';
import { PART } from '../core/parts';
import { COLOR3, basePoint, looseMeshes } from '../render/bricks';
import type { Game } from '../game';

interface Target { b: Loose; i: number; mesh: THREE.Group; mats: THREE.MeshStandardMaterial[]; box: THREE.Box3; frame: THREE.LineSegments }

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
  /** Which pieces of this step are placed. */
  private got: number[] = [];
  private part = -1;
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
    this.part = -1;
    this.finished = false;
    this.spin = 0;
    this.world.clear();
    this.g.view.show([]);
    this.g.stage.setLamps([]);
    const rig = this.g.rig;
    rig.target.set(ox + w / 2, 0.8, oz + d / 2);
    rig.yaw = 0.55; rig.pitch = 0.6;
    rig.dist = 8 + Math.max(w, d) * 1.6;
    this.resume();
    this.show();
  }
  /** Put back what was built the last time. */
  private resume() {
    const kept = this.g.save.guides[this.model.id];
    this.got = [];
    if (!kept || !this.steps[kept.step] || !Array.isArray(kept.got)) return;
    const add = (b: Loose) => { this.g.view.add(this.world.add(b)); this.done++; };
    for (const s of this.steps.slice(0, kept.step)) s.forEach(add);
    this.step = kept.step;
    this.got = kept.got.filter((i) => this.steps[this.step][i]);
    if (this.got.length >= this.steps[this.step].length) this.got = [];
    for (const i of this.got) add(this.steps[this.step][i]);
  }
  /** Take it all apart and begin with the first piece. */
  again() {
    delete this.g.save.guides[this.model.id];
    this.g.saveSoon();
    this.start(this.model.id);
  }
  /** The name of the part being built, for models that have parts. */
  get partName() { return this.model.parts?.[this.part]?.name ?? ''; }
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
    this.lookAtPart();
    for (const [i, b] of this.steps[this.step].entries()) {
      if (this.got.includes(i)) continue;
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
      this.targets.push({ b, i, mesh, mats: [tint, fixed], box, frame });
    }
    this.held = kindOf(this.targets[0].b);
    this.g.rig.target.y = 0.8 + this.steps[this.step][0].y * 0.36;
    this.g.ui.guide();
  }

  /** Bring the part that is being built into view, and say what it is when it is a new one. */
  private lookAtPart() {
    const { parts } = this.model;
    if (!parts) return;
    // Everything before this step, whichever of its pieces are placed.
    let at = this.steps.slice(0, this.step).reduce((n, s) => n + s.length, 0), i = 0, from = 0;
    while (at >= parts[i].count) { at -= parts[i].count; from += parts[i++].count; }
    if (i === this.part) return;
    const began = this.part >= 0;
    this.part = i;
    const box = new THREE.Box3(), all = this.steps.flat().slice(from, from + parts[i].count);
    for (const b of all) {
      const [w, d] = footprint(PART[b.p], b.r);
      box.expandByPoint(new THREE.Vector3(b.x, 0, b.z)).expandByPoint(new THREE.Vector3(b.x + w, 0, b.z + d));
    }
    const rig = this.g.rig, size = box.getSize(new THREE.Vector3());
    rig.target.x = (box.min.x + box.max.x) / 2;
    rig.target.z = (box.min.z + box.max.z) / 2;
    rig.dist = Math.min(46, 11 + Math.max(size.x, size.z) * 1.35);
    if (began) {
      this.g.audio.play('star');
      this.g.hint(`Well done! Next: ${parts[i].name.replace(/^The /, 'the ').replace(/^(A|All|Two|Four) /, (s) => s.toLowerCase())}!`);
    }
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
    this.got.push(t.i);
    if (!this.targets.length) this.got = [];
    this.g.save.guides[this.model.id] = { step: this.targets.length ? this.step : this.step + 1, got: this.got };
    this.g.saveSoon();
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
    delete this.g.save.guides[this.model.id];
    const first = !this.g.save.models.includes(this.model.id);
    if (first) this.g.save.models.push(this.model.id);
    this.g.saveSoon();
    this.g.celebrate();
    this.g.stage.setLamps([...this.world.bricks.values()].filter((b) => PART[b.p].base === 'lamp').map((b) => basePoint(b)));
    if (this.model.parts) {
      // Step back to see the whole thing.
      const { w, d } = boundsOf(this.model.bricks);
      this.g.rig.target.set(SIZE / 2, 0, SIZE / 2);
      this.g.rig.dist = Math.min(56, 12 + Math.max(w, d) * 1.5);
    }
    this.g.rig.target.y = 1 + this.steps[this.steps.length - 1][0].y * 0.2;
    this.g.ui.guide();
    const m = this.model;
    setTimeout(() => { if (this.g.mode === 'guide' && this.finished && this.model === m) this.g.ui.win(m, first); }, 1700);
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
