import * as THREE from 'three';
import { SIZE } from '../core/grid';
import { COLOR3 } from '../render/bricks';
import type { Game } from '../game';
import type { Physics } from './physics';

const R = 0.42, H = 1;
/** Where the tins stand in each round: [sideways, up, back]. */
const pile = (rows: number, z = 0): [number, number, number][] =>
  Array.from({ length: rows }, (_, y) => Array.from({ length: rows - y }, (_, i): [number, number, number] => [(i - (rows - y - 1) / 2) * 0.95, y, z])).flat();
export const ROUNDS: [number, number, number][][] = [
  pile(2),
  pile(3),
  [...pile(2).map(([x, y, z]): [number, number, number] => [x - 2.4, y, z]), ...pile(2).map(([x, y, z]): [number, number, number] => [x + 2.4, y, z])],
  pile(4),
  [...pile(3), ...pile(3, 2.2).map(([x, y, z]): [number, number, number] => [x, y, z])],
];

/** Knock-down: a pile of tins to throw balls at. No clock and no losing: the pile waits until it is down. */
export class Targets {
  on = false;
  round = 0;
  down = 0;
  total = 0;
  private group = new THREE.Group();
  private geo = new THREE.CylinderGeometry(R, R, H - 0.04, 20).translate(0, H / 2, 0);
  private band = new THREE.CylinderGeometry(R + 0.012, R + 0.012, 0.42, 20, 1, true).translate(0, H / 2, 0);
  private white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  private wait = 0;

  constructor(private g: Game) { g.stage.scene.add(this.group); }

  /** Start a round, a few steps in front of Nub if there is room. */
  start(round = this.g.save.rounds % ROUNDS.length) {
    const { phys } = this.g.play;
    if (!phys) { this.g.audio.play('no'); return; }
    this.clear();
    this.on = true;
    this.round = round;
    this.down = 0;
    const spot = this.g.play.openSpot(7);
    this.total = ROUNDS[round].length;
    const s = Math.sin(spot.turn), c = Math.cos(spot.turn);
    ROUNDS[round].forEach(([x, y, z], i) => {
      const can = new THREE.Group();
      const body = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ color: COLOR3[[0, 6, 2, 8, 4][i % 5]], roughness: 0.35 })), band = new THREE.Mesh(this.band, this.white);
      body.castShadow = true;
      can.add(body, band);
      can.position.set(spot.x + x * c + z * s, y * H + 0.002, spot.z - x * s + z * c);
      this.group.add(can);
      phys.addCan(can, R, H);
    });
    this.g.audio.play('snap');
    this.g.learn('wreck');
    this.g.ui.play();
  }
  private clear() {
    this.g.play?.phys?.clearCans();
    this.group.clear();
    clearTimeout(this.wait);
  }
  stop() {
    if (!this.on) return;
    this.clear();
    this.on = false;
    this.g.ui.play();
  }
  update(phys: Physics) {
    if (!this.on || this.down === this.total) return;
    let n = 0;
    const up = new THREE.Vector3();
    for (const c of phys.cans) {
      if (!c.down && !c.body.isSleeping()) {
        const p = c.body.translation();
        up.set(0, 1, 0).applyQuaternion(c.mesh.quaternion);
        // Down means tipped over, fallen off the pile, or rolled into the sea.
        if (up.y < 0.7 || p.y < c.from.y - 0.4 || p.x < 0 || p.z < 0 || p.x > SIZE || p.z > SIZE) { c.down = true; this.g.audio.play('gem', 0.8 + n * 0.05); }
      }
      if (c.down) n++;
    }
    if (n === this.down) return;
    this.down = n;
    if (n === this.total) {
      this.g.save.rounds++;
      this.g.saveSoon();
      this.g.celebrate();
      this.g.ui.starFly('All down! Great throwing!');
      this.wait = window.setTimeout(() => { if (this.g.mode === 'play' && this.on) this.start((this.round + 1) % ROUNDS.length); }, 3500);
    }
    this.g.ui.play();
  }
}
