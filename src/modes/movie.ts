import * as THREE from 'three';
import { splitFilm, type Brick } from '../core/grid';
import { PART, noteOf } from '../core/parts';
import { basePoint } from '../render/bricks';
import type { Game } from '../game';

/** Build movie: every piece snaps back into place in the order it was added. */
export class Movie {
  on = false;
  ended = false;
  private queue: Brick[] = [];
  private next = 0;
  private gap = 0.3;
  private clock = 0;
  private quiet = 0;
  private view = { yaw: 0, pitch: 0, dist: 0, at: new THREE.Vector3() };

  constructor(private g: Game) {}

  start(): boolean {
    this.g.build.putBack();
    const { g } = this, all = [...g.world.bricks.values()];
    if (!all.length) return false;
    if (!this.on) this.view = { yaw: g.rig.yaw, pitch: g.rig.pitch, dist: g.rig.dist, at: g.rig.target.clone() };
    g.build.leave();
    g.input.build = false;
    const { set, film } = splitFilm(all);
    this.queue = film;
    this.on = true;
    this.ended = false;
    this.next = this.quiet = 0;
    this.clock = -0.7;
    this.gap = Math.min(0.32, 14 / film.length);
    g.view.show(set);
    const box = new THREE.Box3();
    for (const b of film) { const p = basePoint(b); box.expandByPoint(p); p.y += PART[b.p].h / 2; box.expandByPoint(p); }
    const size = box.getSize(new THREE.Vector3());
    box.getCenter(g.rig.target);
    g.rig.pitch = 0.5;
    g.rig.dist = Math.min(60, 11 + Math.max(size.x, size.z, size.y * 1.4) * 1.35);
    g.ui.film(true);
    g.resize();
    return true;
  }

  update(dt: number) {
    if (!this.on) return;
    if (!this.g.bits.still) this.g.rig.yaw += dt * 0.28;
    if (this.ended) return;
    this.clock += dt;
    this.quiet -= dt;
    while (this.next < this.queue.length && this.clock >= this.next * this.gap) {
      const b = this.queue[this.next++];
      this.g.view.add(b, true);
      if (PART[b.p].feel === 'music') this.g.audio.tune(noteOf(b.c));
      else if (this.quiet <= 0) { this.g.audio.play('snap', 0.85 + (this.next / this.queue.length) * 0.7); this.quiet = 0.07; }
    }
    if (this.next >= this.queue.length && this.clock > this.queue.length * this.gap + 0.5) {
      this.ended = true;
      this.g.celebrate();
      this.g.ui.film(true);
    }
  }

  stop() {
    if (!this.on) return;
    this.on = false;
    const { g } = this;
    g.view.show(g.world.bricks.values());
    g.input.build = true;
    g.rig.yaw = this.view.yaw; g.rig.pitch = this.view.pitch; g.rig.dist = this.view.dist;
    g.rig.target.copy(this.view.at);
    g.ui.film(false);
    g.resize();
  }
}
