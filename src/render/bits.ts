import * as THREE from 'three';
import { softBox } from './geometry';

const N = 240;
/** Confetti, dust and splashes, all made of tiny bricks. */
export class Bits {
  mesh = new THREE.InstancedMesh(softBox(0.24, 0.16, 0.24, 0.03), new THREE.MeshBasicMaterial(), N);
  private pos = new Float32Array(N * 3);
  private vel = new Float32Array(N * 3);
  private life = new Float32Array(N);
  private next = 0;
  private m = new THREE.Matrix4();
  private e = new THREE.Euler();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) this.mesh.setMatrixAt(i, this.m);
  }

  burst(at: THREE.Vector3, colors: THREE.Color[], count: number, power: number, up = 1) {
    if (this.still) count = Math.min(count, 6);
    for (let k = 0; k < count; k++) {
      const i = this.next++ % N;
      const a = Math.random() * Math.PI * 2, out = Math.random() * power;
      this.pos.set([at.x, at.y, at.z], i * 3);
      this.vel.set([Math.cos(a) * out, (0.5 + Math.random()) * power * up, Math.sin(a) * out], i * 3);
      this.life[i] = 0.7 + Math.random() * 0.8;
      this.mesh.setColorAt(i, colors[k % colors.length]);
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(dt: number) {
    let any = false;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      const j = i * 3;
      this.vel[j + 1] -= 16 * dt;
      for (let k = 0; k < 3; k++) this.pos[j + k] += this.vel[j + k] * dt;
      const s = Math.max(0, Math.min(1, this.life[i] * 3));
      this.e.set(this.life[i] * 7 + i, this.life[i] * 5, i);
      this.m.compose(this.v.fromArray(this.pos, j), this.q.setFromEuler(this.e), this.s.setScalar(s));
      this.mesh.setMatrixAt(i, this.m);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
