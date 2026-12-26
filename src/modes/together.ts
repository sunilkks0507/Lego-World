import * as THREE from 'three';
import type { Hit } from '../core/grid';
import { Input } from '../input';
import { Rig } from '../render/rig';
import type { Game } from '../game';
import { BuildMode } from './build';

/** One child's half of the screen: their own camera, fingers, piece and undo. */
export class Side {
  pad = document.createElement('div');
  cam = new THREE.PerspectiveCamera(42, 1, 0.3, 900);
  rig = new Rig(this.cam);
  build: BuildMode;
  input: Input;
  private ray = new THREE.Raycaster();

  constructor(private g: Game, x: number) {
    this.pad.className = 'pad';
    this.build = new BuildMode(g, this);
    this.input = new Input(this.pad, this.rig, {
      aim: (px, py) => this.build.aim(px, py),
      leave: () => this.build.leave(),
      grab: (px, py) => this.build.grab(px, py),
      drop: (px, py) => this.build.drop(px, py),
      tap: (px, py) => this.build.tap(px, py),
    });
    this.rig.target.set(x, 0, 24);
    this.rig.dist = 26;
    this.rig.jump();
  }

  /** What a finger points at, seen through this half's own camera. */
  castAt(x: number, y: number): Hit | null {
    const r = this.pad.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.cam);
    const { origin: o, direction: d } = this.ray.ray;
    return this.g.world.cast(o.x, o.y, o.z, d.x, d.y, d.z);
  }
}

/** Build together: two children build on one platform, each in their own half of the screen. */
export class Together {
  sides: Side[] = [];
  constructor(private g: Game) {}

  enter() {
    if (!this.sides.length) {
      this.sides = [new Side(this.g, 19), new Side(this.g, 29)];
      this.sides[1].build.color = 7;
    }
    for (const s of this.sides) s.build.enter();
  }
  exit() { for (const s of this.sides) s.build.exit(); }

  /** Match each camera to its half, and keep the middle of the picture above the tray. */
  layout(tray: number) {
    for (const s of this.sides) {
      const { clientWidth: w, clientHeight: h } = s.pad;
      if (!w || !h) continue;
      s.cam.aspect = w / h;
      s.cam.setViewOffset(w, h, 0, Math.round(tray / 2), w, h);
    }
  }
  update(t: number, dt: number) { for (const s of this.sides) { s.build.update(t); s.rig.update(dt); } }
  views() { return this.sides.map((s) => ({ cam: s.cam, box: s.pad.getBoundingClientRect() })); }
}
