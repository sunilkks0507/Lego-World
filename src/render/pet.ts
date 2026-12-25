import * as THREE from 'three';
import { softBox, stud } from './geometry';

export type PetId = 'pup' | 'cat' | 'bunny' | 'duck' | 'dino';
export const PETS: { id: PetId; name: string; coat: string; snack: string; voice: [number, number] }[] = [
  { id: 'pup', name: 'Puppy', coat: '#cf9150', snack: '#fff3df', voice: [330, 0.7] },
  { id: 'cat', name: 'Kitten', coat: '#8d97ab', snack: '#4fb4f5', voice: [620, 1.5] },
  { id: 'bunny', name: 'Bunny', coat: '#f4d5c2', snack: '#ff8a1e', voice: [820, 1.3] },
  { id: 'duck', name: 'Duckling', coat: '#ffcb1f', snack: '#e8b64c', voice: [440, 0.8] },
  { id: 'dino', name: 'Baby dino', coat: '#57b857', snack: '#2fa84f', voice: [210, 1.6] },
];

const mat = (hex: string) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 });

/** A little animal friend, built from the same soft blocks as Nub. It faces +z. */
export class Pet {
  group = new THREE.Group();
  id?: PetId;
  /** Counts down while the animal is dancing after a snack. */
  joy = 0;
  private body = new THREE.Group();
  private legs: THREE.Object3D[] = [];
  private ears: THREE.Object3D[] = [];
  private tail?: THREE.Object3D;
  private walk = 0;

  constructor() { this.group.add(this.body); }

  set(id?: PetId) {
    if (id === this.id) return;
    this.id = id;
    this.body.clear();
    for (const l of this.legs) this.group.remove(l);
    this.legs = []; this.ears = []; this.tail = undefined;
    this.group.visible = !!id;
    if (!id) return;
    const coat = mat(PETS.find((p) => p.id === id)!.coat), dark = mat('#2b2440'), white = mat('#ffffff');
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = this.body) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      to.add(o);
      return o;
    };
    const cone = (r: number, t: number) => new THREE.ConeGeometry(r, t, 4).rotateY(Math.PI / 4).translate(0, t / 2, 0);
    const ball = (r: number) => new THREE.SphereGeometry(r, 12, 9);
    const two = [-1, 1];
    const bird = id === 'duck';

    // Every animal has the same friendly shape: a small body and a big head with one stud on top.
    add(softBox(0.56, 0.46, bird ? 0.66 : 0.84, 0.12), coat, 0, 0.26, -0.1);
    add(softBox(0.66, 0.6, 0.58, 0.14), coat, 0, 0.58, 0.32);
    add(stud(), coat, 0, 1.18, 0.32).scale.setScalar(0.75);
    for (const s of two) {
      add(ball(0.095), white, s * 0.18, 0.96, 0.59).scale.z = 0.5;
      add(ball(0.06), dark, s * 0.17, 0.95, 0.63).scale.z = 0.5;
    }
    const leg = (x: number, z: number, m: THREE.Material) => this.legs.push(add(softBox(0.18, 0.3, 0.2, 0.05), m, x, 0, z, this.group));
    if (bird) for (const s of two) leg(s * 0.14, 0, mat('#ff8a1e'));
    else for (const z of [0.18, -0.4]) for (const s of two) leg(s * 0.18, z, coat);

    if (id === 'pup') {
      const brown = mat('#7a4a28');
      add(softBox(0.36, 0.24, 0.2, 0.07), mat('#fff3df'), 0, 0.62, 0.64);
      add(ball(0.07), dark, 0, 0.84, 0.74);
      for (const s of two) this.ears.push(add(softBox(0.12, 0.42, 0.26, 0.05), brown, s * 0.38, 0.72, 0.3));
      this.tail = add(softBox(0.12, 0.4, 0.12, 0.05), brown, 0, 0.6, -0.5);
    }
    if (id === 'cat') {
      const pink = mat('#ff7eb6');
      add(softBox(0.3, 0.18, 0.12, 0.05), white, 0, 0.64, 0.62);
      add(ball(0.045), pink, 0, 0.82, 0.69);
      for (const s of two) { this.ears.push(add(cone(0.17, 0.3), coat, s * 0.22, 1.14, 0.3)); add(cone(0.09, 0.17), pink, s * 0.22, 1.16, 0.38); }
      this.tail = add(softBox(0.12, 0.7, 0.12, 0.05), coat, 0, 0.5, -0.52);
    }
    if (id === 'bunny') {
      const pink = mat('#ff9dbf');
      add(softBox(0.3, 0.18, 0.12, 0.05), white, 0, 0.64, 0.62);
      add(ball(0.045), pink, 0, 0.82, 0.69);
      for (const s of two) {
        const ear = add(softBox(0.17, 0.62, 0.12, 0.05), coat, s * 0.18, 1.12, 0.22);
        add(softBox(0.08, 0.46, 0.04, 0.015), pink, 0, 0.08, 0.06, ear);
        this.ears.push(ear);
      }
      add(ball(0.15), white, 0, 0.5, -0.56);
    }
    if (id === 'duck') {
      add(softBox(0.36, 0.13, 0.26, 0.05), mat('#ff8a1e'), 0, 0.72, 0.68);
      for (const s of two) this.ears.push(add(softBox(0.1, 0.28, 0.42, 0.05), mat('#f0a800'), s * 0.32, 0.34, -0.1));
      this.tail = add(softBox(0.24, 0.18, 0.2, 0.05), coat, 0, 0.56, -0.44);
    }
    if (id === 'dino') {
      const spike = mat('#ff8a1e');
      add(softBox(0.46, 0.26, 0.2, 0.08), mat('#8bd46f'), 0, 0.62, 0.64);
      for (const s of two) add(ball(0.03), dark, s * 0.1, 0.83, 0.74);
      for (const [y, z, k] of [[1.1, 0.06, 1], [0.7, -0.14, 1.1], [0.7, -0.4, 0.9]]) add(cone(0.13 * k, 0.26 * k), spike, 0, y, z);
      this.tail = add(softBox(0.24, 0.22, 0.5, 0.08), coat, 0, 0.3, -0.66);
    }
  }

  animate(dt: number, speed: number, air: boolean) {
    this.walk += dt * (3 + speed * 2.6);
    this.joy = Math.max(0, this.joy - dt);
    const go = Math.min(1, speed / 2), s = Math.sin(this.walk), hop = this.id === 'bunny' ? 0.3 : 0.06;
    this.legs.forEach((l, i) => { l.position.y = air ? 0.08 : Math.max(0, i % 3 ? s : -s) * 0.12 * go; });
    const jump = Math.abs(Math.sin(this.joy * 9)) * 0.55 * Math.min(1, this.joy * 3);
    this.body.position.y = jump + Math.abs(s) * hop * go;
    if (jump) for (const l of this.legs) l.position.y = jump;
    this.body.scale.y = 1 + (go ? 0 : Math.sin(this.walk * 0.8) * 0.015);
    this.ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * (0.06 + Math.abs(s) * 0.12 * go + (air || jump ? 0.35 : 0)); });
    if (this.tail) this.tail.rotation.y = this.tail.rotation.z = Math.sin(this.walk * 1.6) * (0.18 + (this.joy ? 0.5 : 0));
  }
}
