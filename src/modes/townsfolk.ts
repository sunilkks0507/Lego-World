import * as THREE from 'three';
import { PART } from '../core/parts';
import { SIZE, type World } from '../core/grid';
import { WISHES } from '../core/wishes';
import { Nub } from '../render/nub';
import type { Game } from '../game';

const MOST = 6;
interface Person { nub: Nub; at: [number, number, number]; from: THREE.Vector3; to: THREE.Vector3; t: number; wait: number; turn: number; hop: number }

/** Visitors whose wish came true move in. They stroll around while Nub explores, and jump for joy when Nub is near. */
export class Townsfolk {
  private people: Person[] = [];
  constructor(private g: Game) {}

  places() { return this.people.map((p) => p.nub.group.position); }

  enter(world: World, start: THREE.Vector3) {
    this.exit();
    // Free builds stay empty, so visitors only live in towns.
    if (this.g.isFree) return;
    const all = WISHES.filter((w) => this.g.save.wishes.includes(w.id)).slice(-MOST);
    all.forEach((w, i) => {
      const nub = new Nub(), a = (i / all.length) * Math.PI * 2;
      nub.dress(w.color, w.hat);
      nub.group.scale.setScalar(0.82);
      const at = this.near(world, Math.floor(start.x + Math.cos(a) * 5), Math.floor(start.z + Math.sin(a) * 5));
      if (!at) return;
      const pos = place(at);
      nub.group.position.copy(pos);
      this.g.stage.scene.add(nub.group);
      this.people.push({ nub, at, from: pos.clone(), to: pos.clone(), t: 1, wait: i * 0.4, turn: a, hop: 0 });
    });
  }
  exit() {
    for (const p of this.people) this.g.stage.scene.remove(p.nub.group);
    this.people = [];
  }

  private clear(w: World, x: number, y: number, z: number): boolean {
    if (x < 1 || z < 1 || x >= SIZE - 1 || z >= SIZE - 1) return false;
    for (let k = 0; k < 3; k++) { const b = w.brickAt(x, y + k, z); if (b && PART[b.p].feel !== 'pass') return false; }
    return true;
  }
  private floor(w: World, x: number, z: number, y: number): number | null {
    for (let up = y + 1; up >= Math.max(0, y - 2); up--) {
      const b = up > 0 ? w.brickAt(x, up - 1, z) : undefined;
      if ((up === 0 || (b && PART[b.p].feel !== 'pass')) && this.clear(w, x, up, z)) return up;
    }
    return null;
  }
  private near(w: World, cx: number, cz: number): [number, number, number] | null {
    for (let r = 0; r < SIZE; r++) for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++)
      if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) === r && this.clear(w, x, 0, z)) return [x, 0, z];
    return null;
  }

  update(dt: number, world: World, nub: THREE.Vector3) {
    for (const p of this.people) {
      const g = p.nub.group, close = g.position.distanceTo(nub) < 2.6;
      if (p.t < 1) {
        p.t = Math.min(1, p.t + dt * 1.7);
        g.position.lerpVectors(p.from, p.to, p.t);
        g.position.y += p.from.y === p.to.y ? 0 : Math.sin(p.t * Math.PI) * 0.35;
      } else if (close) {
        // Stop for a happy little jump.
        p.turn = Math.atan2(nub.x - g.position.x, nub.z - g.position.z);
        p.hop += dt * 5;
        g.position.y = p.to.y + Math.abs(Math.sin(p.hop)) * 0.35;
        p.wait = 0.8;
      } else if ((p.wait -= dt) <= 0) {
        g.position.copy(p.to);
        const [x, y, z] = p.at;
        // Something was built or fell here.
        if (!this.clear(world, x, y, z)) { const at = this.near(world, x, z); if (at) { p.at = at; p.to.copy(place(at)); g.position.copy(p.to); } }
        const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ dx, dz, y: this.floor(world, x + dx, z + dz, y) })).filter((q) => q.y !== null);
        const ahead = ways.find((q) => Math.abs(Math.atan2(q.dx, q.dz) - p.turn) < 0.1);
        const way = ahead && Math.random() < 0.75 ? ahead : ways[Math.floor(Math.random() * ways.length)];
        if (way) {
          p.at = [x + way.dx, way.y!, z + way.dz];
          p.from.copy(p.to);
          p.to.copy(place(p.at));
          p.t = 0;
          p.turn = Math.atan2(way.dx, way.dz);
        }
        p.wait = Math.random() < 0.15 ? 1 + Math.random() * 2 : 0;
      }
      g.rotation.y += Math.atan2(Math.sin(p.turn - g.rotation.y), Math.cos(p.turn - g.rotation.y)) * Math.min(1, dt * 9);
      p.nub.animate(dt, p.t < 1 ? 3 : 0, false);
    }
  }
}
const place = ([x, y, z]: [number, number, number]) => new THREE.Vector3(x + 0.5, y / 2, z + 0.5);
