import * as THREE from 'three';
import { COLOR3 } from './bricks';
import { softBox, stud } from './geometry';

export const HATS: { name: string; stars: number }[] = [
  { name: 'No hat', stars: 0 },
  { name: 'Party hat', stars: 2 },
  { name: 'Flower', stars: 5 },
  { name: 'Builder hat', stars: 8 },
  { name: 'Propeller', stars: 12 },
  { name: 'Wizard hat', stars: 18 },
  { name: 'Crown', stars: 25 },
];

const mat = (hex: string) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4 });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  return o;
};

/** Nub: a round-cornered little block with big eyes, stubby feet and one stud on top. */
export class Nub {
  group = new THREE.Group();
  private skin = mat('#ff8a1e');
  private body = new THREE.Group();
  private feet: THREE.Mesh[] = [];
  private hands: THREE.Mesh[] = [];
  private lids: THREE.Group[] = [];
  private hat = new THREE.Group();
  private spin?: THREE.Object3D;
  private walk = 0;
  private squash = 0;
  private blink = 2;

  constructor() {
    const dark = mat('#2b2440'), white = mat('#ffffff');
    this.body.add(mesh(softBox(0.92, 0.98, 0.78, 0.16), this.skin, 0, 0.24, 0));
    this.body.add(mesh(softBox(0.6, 0.34, 0.06, 0.03), mat('#fff3df'), 0, 0.32, 0.38));
    this.body.add(mesh(stud(), this.skin, 0, 1.21, 0));
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      const ball = mesh(new THREE.SphereGeometry(0.17, 16, 12), white);
      ball.scale.z = 0.45;
      const dot = mesh(new THREE.SphereGeometry(0.095, 12, 10), dark, 0, -0.01, 0.055);
      dot.scale.z = 0.5;
      const shine = mesh(new THREE.SphereGeometry(0.032, 8, 6), white, 0.035, 0.04, 0.1);
      eye.add(ball, dot, shine);
      eye.position.set(s * 0.21, 0.88, 0.38);
      this.lids.push(eye);
      this.body.add(eye);
      const foot = mesh(softBox(0.34, 0.24, 0.46, 0.08), dark, s * 0.24, 0, 0.04);
      this.feet.push(foot);
      const hand = mesh(softBox(0.2, 0.3, 0.26, 0.08), this.skin, s * 0.55, 0.46, 0.04);
      this.hands.push(hand);
      this.group.add(foot);
      this.body.add(hand);
    }
    const smile = mesh(new THREE.TorusGeometry(0.1, 0.028, 6, 12, Math.PI), dark, 0, 0.72, 0.4);
    smile.rotation.z = Math.PI;
    this.hat.position.y = 1.22;
    this.body.add(smile, this.hat);
    this.group.add(this.body);
  }

  dress(color: number, hat: number) {
    this.skin.color.copy(COLOR3[color] ?? COLOR3[1]);
    this.hat.clear();
    this.spin = undefined;
    const h = this.hat;
    const cone = (r: number, t: number, m: THREE.Material, y = 0) => mesh(new THREE.ConeGeometry(r, t, 20), m, 0, y + t / 2, 0);
    switch (hat) {
      case 1:
        h.add(cone(0.3, 0.62, mat('#ff7eb6')), mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#ffcb1f'), 0, 0.64, 0));
        break;
      case 2: {
        h.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36), mat('#2fa84f'), 0, 0.2, 0));
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          h.add(mesh(new THREE.SphereGeometry(0.12, 10, 8), mat('#ff7eb6'), Math.cos(a) * 0.15, 0.4, Math.sin(a) * 0.15));
        }
        h.add(mesh(new THREE.SphereGeometry(0.11, 10, 8), mat('#ffcb1f'), 0, 0.42, 0));
        break;
      }
      case 3: {
        const m = mat('#ffcb1f');
        h.add(mesh(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, 0, 0), mesh(softBox(0.96, 0.07, 1.02, 0.03), m, 0, -0.03, 0.05), mesh(softBox(0.12, 0.46, 0.7, 0.05), m, 0, 0, 0));
        break;
      }
      case 4: {
        h.add(mesh(new THREE.SphereGeometry(0.38, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#4fb4f5'), 0, -0.02, 0), mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24), mat('#9aa3b2'), 0, 0.44, 0));
        this.spin = new THREE.Group();
        this.spin.add(mesh(softBox(0.96, 0.05, 0.15, 0.02), mat('#f0413a')));
        this.spin.position.y = 0.55;
        h.add(this.spin);
        break;
      }
      case 5: {
        const m = mat('#8a55e0');
        h.add(mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 24), m, 0, 0.02, 0), cone(0.36, 0.95, m, 0.03), mesh(new THREE.OctahedronGeometry(0.12), mat('#ffcb1f'), 0, 0.42, 0.24));
        break;
      }
      case 6: {
        const m = mat('#ffcb1f');
        h.add(mesh(new THREE.CylinderGeometry(0.36, 0.33, 0.22, 20, 1, true), Object.assign(m.clone(), { side: THREE.DoubleSide }), 0, 0.1, 0));
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const p = cone(0.11, 0.24, m);
          p.position.set(Math.cos(a) * 0.35, 0.3, Math.sin(a) * 0.35);
          h.add(p, mesh(new THREE.SphereGeometry(0.05, 8, 6), mat('#f0413a'), Math.cos(a) * 0.37, 0.12, Math.sin(a) * 0.37));
        }
      }
    }
  }

  land(power = 1) { this.squash = Math.min(1, power); }

  animate(dt: number, speed: number, air: boolean) {
    this.walk += dt * (4 + speed * 2.2);
    const go = air ? 0 : Math.min(1, speed / 3);
    const s = Math.sin(this.walk);
    this.feet[0].position.set(-0.24, Math.max(0, s) * 0.2 * go, 0.04 + Math.cos(this.walk) * 0.2 * go);
    this.feet[1].position.set(0.24, Math.max(0, -s) * 0.2 * go, 0.04 - Math.cos(this.walk) * 0.2 * go);
    this.squash *= Math.exp(-dt * 9);
    const k = this.squash * 0.28;
    this.body.scale.set(1 + k * 0.5, 1 - k, 1 + k * 0.5);
    this.body.position.y = Math.abs(s) * 0.07 * go + (go ? 0 : Math.sin(this.walk * 0.6) * 0.015);
    this.body.rotation.z = s * 0.05 * go;
    this.hands.forEach((h, i) => {
      const side = i ? 1 : -1;
      h.position.y = air ? 0.78 : 0.46;
      h.rotation.x = s * side * 0.8 * go;
      h.position.z = 0.04 + s * side * 0.14 * go;
    });
    this.blink -= dt;
    const shut = this.blink < 0.12 ? 0.1 : 1;
    for (const e of this.lids) e.scale.y = shut;
    if (this.blink < 0) this.blink = 2 + Math.random() * 3;
    if (this.spin) this.spin.rotation.y += dt * (air ? 26 : 5);
  }
}
