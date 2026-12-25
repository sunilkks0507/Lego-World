import * as THREE from 'three';
import { SIZE, World, footprint } from '../core/grid';
import { MODEL, sameBuild, type Model } from '../core/models';
import { PART } from '../core/parts';
import { pack, unpack } from '../core/store';
import { looseMeshes } from '../render/bricks';
import type { Game } from '../game';

/**
 * Copy a model: an empty platform, a finished model to look at, and no instructions.
 * Placing pieces is handled by BuildMode. This class looks after the model and the close-up view of it.
 */
export class CopyMode {
  model!: Model;
  /** The child's own build, kept apart from their worlds. */
  world = new World();
  /** True while the model fills the screen. */
  looking = false;
  private shown?: THREE.Group;
  private view = { yaw: 0, pitch: 0, dist: 0, at: new THREE.Vector3() };

  constructor(private g: Game) {}

  /** Open a model, with whatever was already built for it. */
  start(id: string) {
    this.model = MODEL[id];
    this.world.clear();
    for (const b of unpack(this.g.save.copies[id] ?? [])) if (this.world.fits(b)) this.world.add(b);
  }

  save() {
    if (this.world.bricks.size) this.g.save.copies[this.model.id] = pack([...this.world.bricks.values()].sort((a, b) => a.id - b.id));
    else delete this.g.save.copies[this.model.id];
  }

  /** Zoom in: swap the platform for the finished model, which can be turned and zoomed. */
  look() {
    if (this.looking) return;
    this.looking = true;
    const { rig, stage, view, build, input } = this.g;
    build.leave();
    input.build = false;
    this.view = { yaw: rig.yaw, pitch: rig.pitch, dist: rig.dist, at: rig.target.clone() };
    let w = 0, d = 0, h = 0;
    for (const b of this.model.bricks) {
      const [bw, bd] = footprint(PART[b.p], b.r);
      w = Math.max(w, b.x + bw); d = Math.max(d, b.z + bd); h = Math.max(h, (b.y + PART[b.p].h) / 2);
    }
    this.shown = looseMeshes(this.model.bricks);
    for (const m of this.shown.children) m.castShadow = m.receiveShadow = true;
    this.shown.position.set(Math.round((SIZE - w) / 2), 0, Math.round((SIZE - d) / 2));
    stage.scene.add(this.shown);
    view.group.visible = false;
    view.dirty = true;
    stage.setLamps([]);
    rig.target.set(SIZE / 2, h / 2, SIZE / 2);
    rig.near = 5; rig.far = 34;
    rig.yaw = 0.6; rig.pitch = 0.42;
    rig.dist = 5 + Math.max(w, d, h * 1.3) * 1.55;
    this.g.ui.look(true);
    this.g.resize();
  }

  /** Zoom out: back to the platform, exactly as it was left. */
  back() {
    if (!this.looking) return;
    this.looking = false;
    const { rig, stage, view, build, input } = this.g;
    if (this.shown) stage.scene.remove(this.shown);
    this.shown = undefined;
    view.group.visible = true;
    view.dirty = true;
    input.build = true;
    rig.near = 7; rig.far = 90;
    rig.yaw = this.view.yaw; rig.pitch = this.view.pitch; rig.dist = this.view.dist;
    rig.target.copy(this.view.at);
    build.lamps();
    this.g.ui.look(false);
    this.g.resize();
  }

  /** The child decides when it is done. Every finish is a good one, and an exact copy gets an extra cheer. */
  finish() {
    const mine = [...this.world.bricks.values()];
    if (!mine.length) { this.g.audio.play('no'); this.g.hint('Snap some pieces on first!'); return; }
    const exact = sameBuild(mine, this.model.bricks);
    // The star is for a real try, so one lonely brick does not earn it.
    const star = !this.g.save.copied.includes(this.model.id) && mine.length >= this.model.bricks.length / 2;
    if (star) this.g.save.copied.push(this.model.id);
    this.g.saveSoon();
    this.g.celebrate();
    this.g.ui.finished(this.model, mine, exact, star);
  }
}
