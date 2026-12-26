import * as THREE from 'three';
import { SIZE, boundsOf } from '../core/grid';
import type { Model } from '../core/models';
import { looseMeshes } from '../render/bricks';
import type { Game } from '../game';

/** How long to wait at the furthest zoom before scrolling out leaves, so one long scroll does not. */
const LINGER = 250;

/** The close-up of a finished model, used by "Copy a model" and guided builds. */
export class Viewer {
  /** True while the model fills the screen. */
  on = false;
  private shown?: THREE.Group;
  private view = { yaw: 0, pitch: 0, dist: 0, at: new THREE.Vector3(), build: false };
  private hidden: THREE.Object3D[] = [];
  private box = new THREE.Box3();
  private farAt = 0;
  private left = -1e9;

  constructor(private g: Game) {}

  /** Swap what is on the island for the finished model, which can be turned and zoomed. */
  look(model: Model, hide: THREE.Object3D[]) {
    if (this.on) return;
    this.on = true;
    const { rig, stage, view, build, input } = this.g;
    build.leave();
    this.view = { yaw: rig.yaw, pitch: rig.pitch, dist: rig.dist, at: rig.target.clone(), build: input.build };
    input.build = false;
    const { w, d, h: half } = boundsOf(model.bricks), h = half / 2;
    this.shown = looseMeshes(model.bricks);
    for (const m of this.shown.children) m.castShadow = m.receiveShadow = true;
    const x = Math.round((SIZE - w) / 2), z = Math.round((SIZE - d) / 2);
    this.shown.position.set(x, 0, z);
    this.box.min.set(x, 0, z);
    this.box.max.set(x + w, h, z + d);
    stage.scene.add(this.shown);
    this.hidden = hide.filter((o) => o.visible);
    for (const o of this.hidden) o.visible = false;
    view.dirty = true;
    stage.setLamps([]);
    this.box.getCenter(rig.target);
    rig.yaw = 0.6; rig.pitch = 0.42;
    rig.dist = 5 + Math.max(w, d, h * 1.3) * 1.55;
    rig.near = 2.4; rig.far = rig.dist * 1.35;
    rig.free = this.box;
    this.farAt = 0;
    this.g.ui.look(true);
    this.g.resize();
  }

  /** Back to building, exactly as it was left. */
  back() {
    if (!this.on) return;
    this.on = false;
    const { rig, stage, view, input } = this.g;
    if (this.shown) stage.scene.remove(this.shown);
    this.shown = undefined;
    for (const o of this.hidden) o.visible = true;
    view.dirty = true;
    input.build = this.view.build;
    rig.free = undefined;
    rig.near = 7; rig.far = 90;
    rig.yaw = this.view.yaw; rig.pitch = this.view.pitch; rig.dist = this.view.dist;
    rig.target.copy(this.view.at);
    this.g.ui.look(false);
    this.g.resize();
  }

  /** Zoom towards whatever is under the pointer. Zooming out past the end goes back to building. */
  zoom(k: number, x: number, y: number): boolean {
    // The end of the scroll that closed the model must not zoom the world too.
    if (!this.on) return performance.now() - this.left < LINGER * 2;
    const { rig } = this.g, was = rig.dist;
    if (k > 1 && was >= rig.far - 0.01) {
      const now = performance.now();
      if (!this.farAt) this.farAt = now;
      if (now - this.farAt > LINGER) { this.back(); this.left = now; }
      return true;
    }
    this.farAt = 0;
    rig.zoom(k);
    if (rig.dist >= was) {
      // Drift back to the middle on the way out.
      this.box.getCenter(this.tmp);
      rig.target.lerp(this.tmp, Math.min(1, (rig.dist - was) / Math.max(0.01, rig.far - was)));
      return true;
    }
    const ray = this.g.rayAt(x, y).ray;
    const point = ray.intersectBox(this.box, this.tmp);
    if (point) rig.target.lerp(point, 1 - rig.dist / was);
    return true;
  }
  private tmp = new THREE.Vector3();
}
