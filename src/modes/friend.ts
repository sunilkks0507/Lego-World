import * as THREE from 'three';
import { PETS, Pet, type PetId } from '../render/pet';
import { solid } from '../render/bricks';
import { geometryOf } from '../render/geometry';
import type { Game } from '../game';

const NEAR = 1.7;

/**
 * An animal that comes along while exploring. It walks exactly where Nub walked,
 * so it can never get stuck. It is never hungry or sad: snacks are only for fun.
 */
export class Friend {
  pet = new Pet();
  pos = new THREE.Vector3();
  private trail: THREE.Vector3[] = [];
  private last = new THREE.Vector3();
  private facing = 0;
  private time = 0;
  private snack = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshStandardMaterial({ roughness: 0.5 }));
  private fly = 0;
  private from = new THREE.Vector3();
  private hearts: { o: THREE.Mesh; t: number }[] = [];

  constructor(private g: Game) {
    this.snack.visible = this.pet.group.visible = false;
    g.stage.scene.add(this.pet.group, this.snack);
  }
  get kind() { return PETS.find((p) => p.id === this.g.save.pet); }

  enter(at: THREE.Vector3, facing: number) {
    this.pet.set(this.g.save.pet || undefined);
    this.time = this.fly = 0;
    this.facing = facing;
    this.reset(at);
    this.pos.x += Math.cos(facing);
    this.pos.z -= Math.sin(facing);
  }
  exit() {
    this.pet.group.visible = this.snack.visible = false;
    for (const x of this.hearts) this.g.stage.scene.remove(x.o);
    this.hearts = [];
  }
  private reset(at: THREE.Vector3) {
    this.trail = [];
    this.last.copy(at);
    this.pos.copy(at);
  }

  choose(id: PetId | '') {
    this.g.save.pet = id;
    this.pet.set(id || undefined);
    this.pet.group.visible = !!id;
    this.snack.visible = false;
    this.fly = 0;
    if (id) { this.pet.joy = 0.9; this.speak(); } else this.g.audio.play('tap');
    this.g.saveSoon();
    this.g.ui.play();
  }
  private speak() { const k = this.kind; if (k) this.g.audio.pet(...k.voice); }

  /** Toss a snack to the animal. */
  feed(nub: THREE.Vector3) {
    if (!this.kind || this.fly > 0) return;
    (this.snack.material as THREE.MeshStandardMaterial).color.set(this.kind.snack);
    this.from.copy(nub).y += 0.9;
    this.fly = 0.0001;
    this.snack.visible = true;
    this.g.audio.play('throw');
  }

  /** `ride` is where the animal sits while Nub is driving. */
  update(dt: number, nub: THREE.Vector3, facing: number, ride?: THREE.Vector3) {
    if (!this.kind) return;
    const was = this.pos.clone();
    if (ride) {
      this.reset(ride);
      this.facing = facing;
    } else {
      // Nub was put back on land, or hopped out of a car.
      if (nub.distanceTo(this.last) > 3) this.reset(nub);
      if (nub.distanceTo(this.last) > 0.2) { this.last.copy(nub); this.trail.push(nub.clone()); }
      let way = 0, a = this.pos;
      for (const p of this.trail) { way += a.distanceTo(p); a = p; }
      let step = Math.min(way - NEAR, Math.min(11, (way - NEAR) * 4) * dt);
      while (step > 0 && this.trail.length) {
        const p = this.trail[0], d = this.pos.distanceTo(p);
        if (d > step) { this.pos.lerp(p, step / d); break; }
        this.pos.copy(p);
        this.trail.shift();
        step -= d;
      }
      const dx = this.pos.x - was.x, dz = this.pos.z - was.z, moving = Math.hypot(dx, dz) > dt * 0.4;
      const to = moving ? Math.atan2(dx, dz) : Math.atan2(nub.x - this.pos.x, nub.z - this.pos.z);
      this.facing += Math.atan2(Math.sin(to - this.facing), Math.cos(to - this.facing)) * (1 - Math.exp(-dt * 9));
    }
    const speed = ride ? 0 : Math.hypot(this.pos.x - was.x, this.pos.z - was.z) / Math.max(dt, 0.001);
    this.pet.group.position.copy(this.pos);
    this.pet.group.rotation.y = this.facing;
    this.pet.animate(dt, speed, !ride && Math.abs(this.pos.y - was.y) > dt * 1.5);

    if (this.fly > 0) {
      this.fly += dt / 0.55;
      const mouth = this.pos.clone();
      mouth.y += 0.8;
      this.snack.position.lerpVectors(this.from, mouth, Math.min(1, this.fly)).y += Math.sin(Math.min(1, this.fly) * Math.PI) * 1.2;
      this.snack.rotation.x += dt * 9;
      if (this.fly >= 1) this.eat();
    }
    for (const x of [...this.hearts]) {
      x.t += dt;
      x.o.position.y += dt * 1.1;
      x.o.rotation.y += dt * 2;
      x.o.scale.setScalar(0.28 * Math.min(1, x.t * 6, (1.5 - x.t) * 3));
      if (x.t > 1.45) { this.g.stage.scene.remove(x.o); this.hearts.splice(this.hearts.indexOf(x), 1); }
    }
    this.time += dt;
    if (this.time > 9) this.g.learn('pet');
  }

  private eat() {
    this.fly = 0;
    this.snack.visible = false;
    this.pet.joy = 1.05;
    this.g.audio.play('munch');
    this.speak();
    this.g.bits.burst(this.snack.position, [(this.snack.material as THREE.MeshStandardMaterial).color], 6, 2.5);
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Mesh(geometryOf('heart').tint, solid(9));
      o.position.set(this.pos.x + (i - 1) * 0.55, this.pos.y + 1.2 + (i % 2) * 0.35, this.pos.z);
      o.scale.setScalar(0.01);
      this.g.stage.scene.add(o);
      this.hearts.push({ o, t: 0 });
    }
  }
}
