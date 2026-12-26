import * as THREE from 'three';
import { SIZE } from '../core/grid';

/** The camera: circles around a point, with everything eased. */
export class Rig {
  target = new THREE.Vector3(SIZE / 2, 0, SIZE / 2);
  yaw = 0.6;
  pitch = 0.62;
  dist = 44;
  minPitch = 0.08;
  /** How close and how far the player may zoom. */
  near = 7;
  far = 90;
  /** Set while looking at one model: panning then also goes up and down, but never leaves this box. */
  free?: THREE.Box3;
  private t = this.target.clone();
  private y = this.yaw;
  private p = this.pitch;
  private d = this.dist;
  constructor(public cam: THREE.PerspectiveCamera) {}

  orbit(dx: number, dy: number) {
    this.yaw -= dx * 0.0062;
    this.pitch = Math.min(1.5, Math.max(this.minPitch, this.pitch + dy * 0.005));
  }
  zoom(k: number) {
    this.dist = Math.min(this.far, Math.max(this.near, this.dist * k));
  }
  pan(dx: number, dy: number) {
    const k = this.dist * 0.0016;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    if (this.free) {
      this.target.add(new THREE.Vector3(-dx * c * k, dy * k, dx * s * k)).clamp(this.free.min, this.free.max);
      return;
    }
    this.target.x += (-dx * c - dy * s) * k;
    this.target.z += (dx * s - dy * c) * k;
    this.target.x = Math.min(SIZE, Math.max(0, this.target.x));
    this.target.z = Math.min(SIZE, Math.max(0, this.target.z));
  }
  jump() {
    this.t.copy(this.target); this.y = this.yaw; this.p = this.pitch; this.d = this.dist;
  }
  /** `reach` can pull the camera in when something is in the way. */
  update(dt: number, reach?: (from: THREE.Vector3, dir: THREE.Vector3, dist: number) => number) {
    const k = 1 - Math.exp(-dt * 12);
    this.t.lerp(this.target, k);
    this.y += (this.yaw - this.y) * k;
    this.p += (this.pitch - this.p) * k;
    this.d += (this.dist - this.d) * k;
    // Tall, narrow phone screens need to stand further back to see the same width.
    const wide = Math.min(1.75, Math.max(1, 1.15 / this.cam.aspect));
    const dir = new THREE.Vector3(Math.sin(this.y) * Math.cos(this.p), Math.sin(this.p), Math.cos(this.y) * Math.cos(this.p));
    let dist = this.d * wide;
    if (reach) dist = reach(this.t, dir, dist);
    this.cam.position.copy(this.t).addScaledVector(dir, dist);
    if (this.cam.position.y < 0.3) this.cam.position.y = 0.3;
    this.cam.lookAt(this.t);
    this.cam.updateMatrixWorld();
  }
}
