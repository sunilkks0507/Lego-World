import * as THREE from 'three';
import { compareBuild } from '../core/compare';
import { PART } from '../core/parts';
import { footprint, type Loose } from '../core/grid';
import { COLOR3, looseMeshes } from '../render/bricks';
import type { Game } from '../game';

const SHOW = 6;

/** "What's different?" in Copy a model: the next few missing pieces glow, and pieces that do not belong get a frame. */
export class DifferenceView {
  private group = new THREE.Group();
  private mats: THREE.MeshStandardMaterial[] = [];
  private line = new THREE.LineBasicMaterial({ color: '#ff3b30', depthTest: false, transparent: true });
  private edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));

  constructor(private g: Game) { g.stage.scene.add(this.group); }

  show(mine: Loose[], model: Loose[]) {
    this.clear();
    const { right, extra, missing } = compareBuild(mine, model);
    if (!mine.length || !right) { this.g.audio.play('no'); this.g.hint('Start with the bottom of the model, then ask me again!'); return; }
    if (!extra.length && !missing.length) { this.g.audio.play('star'); this.g.hint('It is a perfect match! Tap the green tick.'); return; }
    const next = [...missing].sort((a, b) => a.y - b.y).slice(0, SHOW);
    for (const b of next) {
      const m = new THREE.MeshStandardMaterial({ color: COLOR3[b.c], emissive: COLOR3[b.c], emissiveIntensity: 0.4, transparent: true, opacity: 0.5 });
      const f = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5 });
      this.mats.push(m, f);
      this.group.add(looseMeshes([b], { tint: () => m, fixed: () => f, glow: () => f }));
    }
    for (const b of extra.slice(0, 40)) {
      const [w, d] = footprint(PART[b.p], b.r), h = PART[b.p].h, o = new THREE.LineSegments(this.edges, this.line);
      o.position.set(b.x + w / 2, (b.y + h / 2) / 2, b.z + d / 2);
      o.scale.set(w + 0.1, h / 2 + 0.1, d + 0.1);
      o.renderOrder = 3;
      this.group.add(o);
    }
    this.g.audio.play('gem');
    const n = `${right} of ${model.length} pieces are just right!`;
    this.g.hint(extra.length ? `${n} Look at the ones with a red frame.` : `${n} The glowing ones come next.`);
  }
  clear() {
    this.group.clear();
    for (const m of this.mats) m.dispose();
    this.mats = [];
  }
  update(t: number) {
    for (const m of this.mats) m.opacity = 0.5 + Math.sin(t * 5) * 0.25;
    this.line.opacity = 0.7 + Math.sin(t * 5) * 0.3;
  }
}
