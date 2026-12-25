import * as THREE from 'three';
import { COLORS, PART, noteOf } from '../core/parts';
import { MAX_BRICKS, SIZE, TOP, groupPiece, singlePiece, type Brick, type Hit, type Loose, type Piece } from '../core/grid';
import { IDEAS } from '../core/ideas';
import { MODEL } from '../core/models';
import { basePoint, COLOR3, looseMeshes } from '../render/bricks';
import type { Rig } from '../render/rig';
import type { Game } from '../game';

export type Tool = 'build' | 'move' | 'paint' | 'erase';
interface Change { add: Brick[]; del: Brick[] }

const ghostMats = COLOR3.map((c) => new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.62, roughness: 0.4, emissive: c, emissiveIntensity: 0.18 }));
const ghostFixed = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.62 });

/** Free building: place, move, paint and take away pieces. */
export class BuildMode {
  tool: Tool = 'build';
  /** A piece id, or `m:` and a model id. */
  held = 'b24';
  color = 0;
  turn = 0;
  private undoList: Change[] = [];
  private redoList: Change[] = [];
  private ghost = new THREE.Group();
  private ghostKey = '';
  private frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffffff' }));
  private pointer: { x: number; y: number } | null = null;
  private cursor: { x: number; z: number } | null = null;

  /** Told after every change, so a tray can keep up. */
  onChange?: () => void;

  /** `eye` is whose camera is used: the game's own, or one half of "Build together". */
  constructor(private g: Game, private eye: { castAt(x: number, y: number): Hit | null; rig: Rig } = g) {
    this.frame.visible = this.ghost.visible = false;
    g.stage.scene.add(this.ghost, this.frame);
  }

  /** Take every piece off the platform. One undo brings them all back. */
  clearAll() {
    const all = [...this.g.world.bricks.values()];
    if (!all.length) return;
    this.commit([], all);
    this.g.audio.play('whoosh');
    this.refresh();
  }

  enter() {
    this.undoList = [];
    this.redoList = [];
    this.g.view.show(this.g.world.bricks.values());
    this.lamps();
  }
  exit() { this.leave(); this.cursor = null; }

  get canUndo() { return this.undoList.length > 0; }
  get canRedo() { return this.redoList.length > 0; }

  private piece(): Piece {
    return this.held.startsWith('m:')
      ? groupPiece(MODEL[this.held.slice(2)].bricks, this.turn)
      : singlePiece(this.held, this.turn, this.color);
  }

  pick(held: string) { this.held = held; this.tool = 'build'; this.refresh(); }
  setTool(t: Tool) { this.tool = t; this.refresh(); }
  setColor(c: number) {
    this.color = c;
    if (PART[this.held]?.feel === 'music') this.g.audio.tune(noteOf(c));
    this.refresh();
  }
  rotate() { this.turn = (this.turn + 1) & 3; this.g.audio.play('turn'); this.refresh(); }

  private hit(): Hit | null {
    if (this.pointer) return this.eye.castAt(this.pointer.x, this.pointer.y);
    if (this.cursor) return this.g.world.cast(this.cursor.x + 0.5, TOP, this.cursor.z + 0.5, 0, -1, 0);
    return null;
  }

  aim(x: number, y: number) { this.pointer = { x, y }; this.cursor = null; this.refresh(); }
  leave() { this.pointer = null; if (!this.cursor) this.ghost.visible = this.frame.visible = false; }

  /** Update the see-through preview, or the outline around the piece a tool would touch. */
  refresh() {
    this.ghost.visible = this.frame.visible = false;
    const hit = this.hit();
    if (!hit) return;
    if (this.tool !== 'build') {
      const b = this.g.world.brickAt(hit.x, hit.y, hit.z);
      if (b) this.outline(b);
      return;
    }
    const piece = this.piece();
    const at = this.g.world.settle(piece, hit);
    if (!at) return;
    const key = `${this.held}|${this.turn}|${this.color}`;
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghost.clear();
      this.ghost.add(looseMeshes(piece.items, { tint: (c) => ghostMats[c], fixed: () => ghostFixed }));
    }
    this.ghost.position.set(at.x, at.y / 2, at.z);
    this.ghost.visible = true;
    if (this.cursor) { this.frameBox(at.x, at.y, at.z, piece.w, piece.h, piece.d); }
  }
  private outline(b: Brick) {
    const p = PART[b.p], [w, d] = b.r % 2 ? [p.d, p.w] : [p.w, p.d];
    this.frameBox(b.x, b.y, b.z, w, p.h, d);
  }
  private frameBox(x: number, y: number, z: number, w: number, h: number, d: number) {
    this.frame.position.set(x + w / 2, (y + h / 2) / 2, z + d / 2);
    this.frame.scale.set(w + 0.08, h / 2 + 0.08, d + 0.08);
    this.frame.visible = true;
  }

  tap(x: number, y: number) {
    this.pointer = { x, y };
    this.act();
    this.refresh();
  }

  private act() {
    const hit = this.hit(), { world, audio } = this.g;
    if (!hit) return;
    if (this.tool === 'build') {
      const piece = this.piece();
      const at = world.settle(piece, hit);
      if (!at) return audio.play('no');
      if (world.bricks.size + piece.items.length > MAX_BRICKS) {
        audio.play('no');
        return this.g.hint('This world is full! Take some pieces away, or start a new world.');
      }
      const whole = this.held.startsWith('m:');
      const add = piece.items.map((b) => ({ ...b, x: b.x + at.x, y: b.y + at.y, z: b.z + at.z, ...(whole ? { s: 1 as const } : {}) }));
      this.commit(add, []);
      if (!whole && PART[add[0].p].feel === 'music') audio.tune(noteOf(add[0].c));
      audio.play(whole ? 'whoosh' : 'snap', 1.25 - Math.min(0.5, PART[add[0].p].w * PART[add[0].p].d * 0.04));
      return;
    }
    const b = world.brickAt(hit.x, hit.y, hit.z);
    if (!b) return;
    const mid = basePoint(b).setY((b.y + PART[b.p].h / 2) / 2);
    if (this.tool === 'erase') {
      this.commit([], [b]);
      this.g.bits.burst(mid, [COLOR3[b.c]], 8, 4);
      audio.play('pop');
    } else if (this.tool === 'paint') {
      if (b.c === this.color) return;
      this.commit([{ ...b, c: this.color }], [b]);
      this.g.bits.burst(mid, [COLOR3[this.color]], 6, 3);
      audio.play('paint');
      if (PART[b.p].feel === 'music') audio.tune(noteOf(this.color));
    } else {
      this.commit([], [b]);
      this.held = b.p; this.color = b.c; this.turn = b.r;
      this.tool = 'build';
      audio.play('pop');
      this.g.ui.build();
    }
  }

  private commit(add: (Loose & { id?: number })[], del: Brick[]) {
    const ch: Change = { add: [], del };
    for (const b of del) this.take(b.id);
    for (const b of add) ch.add.push(this.put(b, true));
    this.undoList.push(ch);
    if (this.undoList.length > 200) this.undoList.shift();
    this.redoList = [];
    this.changed();
  }
  private put(b: Loose & { id?: number }, snap = false): Brick {
    const brick = this.g.world.add(b);
    this.g.view.add(brick, snap);
    return brick;
  }
  private free(b: Brick) { return !this.g.world.bricks.has(b.id) && this.g.world.fits(b); }
  private take(id: number) { this.g.world.remove(id); this.g.view.remove(id); }

  undo() {
    const c = this.undoList.pop();
    if (!c) return;
    // In "Build together" the other child may have moved things since, so only undo what still fits.
    for (const b of c.add) this.take(b.id);
    for (const b of c.del) if (this.free(b)) this.put(b);
    this.redoList.push(c);
    this.g.audio.play('pop');
    this.changed();
    this.refresh();
  }
  redo() {
    const c = this.redoList.pop();
    if (!c) return;
    for (const b of c.del) this.take(b.id);
    for (const b of c.add) if (this.free(b)) this.put(b, true);
    this.undoList.push(c);
    this.g.audio.play('snap');
    this.changed();
    this.refresh();
  }

  lamps() {
    this.g.stage.setLamps([...this.g.world.bricks.values()].filter((b) => b.p === 'lamp').map((b) => basePoint(b)));
  }
  private changed() {
    this.lamps();
    this.g.saveSoon();
    this.checkIdeas();
    this.g.ui.buildState();
    this.onChange?.();
    // Free builds stay free of tips and goals.
    if (this.g.world.bricks.size && !this.g.isFree) this.g.learn('look');
  }

  own(): Brick[] { return [...this.g.world.bricks.values()].filter((b) => !b.s); }

  private checkIdeas() {
    if (this.g.mode !== 'build' || this.g.isFree) return;
    const own = this.own();
    for (const idea of IDEAS) {
      if (this.g.save.ideas.includes(idea.id) || idea.count(own) < idea.goal) continue;
      this.g.save.ideas.push(idea.id);
      this.g.celebrate();
      this.g.ui.starFly(`You did it! ${idea.text}`);
      break;
    }
  }

  key(e: KeyboardEvent): boolean {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { if (e.shiftKey) this.redo(); else this.undo(); return true; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { this.redo(); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const arrows: Record<string, [number, number]> = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
    if (arrows[k]) {
      // Arrow keys follow the screen, whichever way the camera is turned.
      const [ax, az] = arrows[k];
      const q = Math.round(this.eye.rig.yaw / (Math.PI / 2));
      const c = Math.round(Math.cos((q * Math.PI) / 2)), s = Math.round(Math.sin((q * Math.PI) / 2));
      const from = this.cursor ?? { x: Math.round(this.eye.rig.target.x), z: Math.round(this.eye.rig.target.z) };
      const lim = (v: number) => Math.min(SIZE - 1, Math.max(0, v));
      this.pointer = null;
      this.cursor = { x: lim(from.x + ax * c + az * s), z: lim(from.z - ax * s + az * c) };
      this.eye.rig.target.x += (this.cursor.x - this.eye.rig.target.x) * 0.35;
      this.eye.rig.target.z += (this.cursor.z - this.eye.rig.target.z) * 0.35;
      this.refresh();
      return true;
    }
    if ((k === 'enter' || k === ' ') && this.cursor) { this.act(); this.refresh(); return true; }
    switch (k) {
      case 'r': this.rotate(); return true;
      case 'b': this.setTool('build'); break;
      case 'm': this.setTool('move'); break;
      case 'p': this.setTool('paint'); break;
      case 'x': case 'delete': case 'backspace': this.setTool('erase'); break;
      case 'c': this.setColor((this.color + 1) % COLORS.length); break;
      default: return false;
    }
    this.g.ui.build();
    return true;
  }

  update(t: number) {
    const o = 0.56 + Math.sin(t * 5) * 0.12;
    if (this.ghost.visible) { for (const m of ghostMats) m.opacity = o; ghostFixed.opacity = o; }
  }
}
