import * as THREE from 'three';
import { COLORS, PART, canResize, noteOf, resize, tipped, TIPS, type Resize } from '../core/parts';
import { MAX_BRICKS, SIZE, TOP, boundsOf, footprint, groupPiece, mirrorOf, singlePiece, type Brick, type Hit, type Loose, type Piece } from '../core/grid';
import { IDEAS } from '../core/ideas';
import { WISHES, granted, type Wish } from '../core/wishes';
import { MODEL } from '../core/models';
import { MAX_STAMPS, pack, unpack } from '../core/store';
import { buildAt } from '../core/vehicle';
import { basePoint, COLOR3, looseMeshes } from '../render/bricks';
import type { Rig } from '../render/rig';
import type { Game } from '../game';

export type Tool = 'build' | 'move' | 'paint' | 'size' | 'stamp' | 'erase';
interface Change { add: Brick[]; del: Brick[] }

const ghostMats = COLOR3.map((c) => new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.62, roughness: 0.4, emissive: c, emissiveIntensity: 0.18 }));
const ghostFixed = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.62 });

/** The box around some pieces. */
const cornerOf = (all: Brick[]) => {
  const x = Math.min(...all.map((b) => b.x)), y = Math.min(...all.map((b) => b.y)), z = Math.min(...all.map((b) => b.z));
  return { x, y, z, ...boundsOf(all.map((b) => ({ ...b, x: b.x - x, y: b.y - y, z: b.z - z }))) };
};

/** Free building: place, move, paint and take away pieces. */
export class BuildMode {
  tool: Tool = 'build';
  /** A piece id, `m:` and a model id, or `s:` and the id of one of the child's own models. */
  held = 'b24';
  color = 0;
  turn = 0;
  /** Which side the piece in hand lies on. */
  tip = 0;
  /** The piece picked with the Size tool. */
  chosen = 0;
  /** With the Move tool: move one piece, or the whole build it belongs to. */
  whole = false;
  /** Pieces picked up by the Move tool. They are out of the world until they are put down. */
  carry: { bricks: Brick[]; turn: number; tip: number } | null = null;
  /** Everything placed on one side also appears on the other. */
  mirror = false;
  private undoList: Change[] = [];
  private redoList: Change[] = [];
  private ghost = new THREE.Group();
  private ghostKey = '';
  private frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffffff' }));
  private warn = new THREE.LineSegments(this.frame.geometry, new THREE.LineBasicMaterial({ color: '#ff2f2f', depthTest: false, transparent: true }));
  private twin = new THREE.Group();
  private glass = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, 14).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  private pointer: { x: number; y: number } | null = null;
  private cursor: { x: number; z: number } | null = null;
  /** Where the piece in hand was last seen, and whether to keep showing it there while a button is pressed. */
  private last: { x: number; z: number } | null = null;
  private peek = false;

  /** Told after every change, so a tray can keep up. */
  onChange?: () => void;

  /** `eye` is whose camera is used: the game's own, or one half of "Build together". */
  constructor(private g: Game, private eye: { castAt(x: number, y: number): Hit | null; rig: Rig } = g) {
    this.frame.visible = this.ghost.visible = this.warn.visible = this.glass.visible = this.twin.visible = false;
    this.glass.position.set(SIZE / 2, 7, SIZE / 2);
    g.stage.scene.add(this.ghost, this.twin, this.frame, this.warn, this.glass);
  }

  /** Take every piece off the platform. One undo brings them all back. */
  clearAll() {
    this.putBack();
    const all = [...this.g.world.bricks.values()];
    if (!all.length) return;
    this.commit([], all);
    this.g.audio.play('whoosh');
    this.refresh();
  }

  enter() {
    this.carry = null;
    this.undoList = [];
    this.redoList = [];
    this.g.view.show(this.g.world.bricks.values());
    this.lamps();
    this.chosen = this.tip = 0;
    this.last = null;
    this.peek = false;
    if (this.g.mode !== 'home') this.glass.visible = this.mirror;
  }
  exit() { this.putBack(); this.leave(); this.cursor = null; this.chosen = 0; this.warn.visible = this.frame.visible = this.glass.visible = false; }

  /** Switch the mirror on or off. */
  flipMirror() {
    this.mirror = !this.mirror;
    this.glass.visible = this.mirror;
    this.g.audio.play(this.mirror ? 'star' : 'tap');
    this.ghostKey = '';
    this.refresh();
  }

  get canUndo() { return this.undoList.length > 0; }
  get canRedo() { return this.redoList.length > 0; }

  private piece(): Piece {
    if (this.carry) {
      const { bricks, turn, tip } = this.carry;
      return groupPiece(tip ? bricks.map((b) => ({ ...b, p: tipped(b.p, PART[b.p].tip + tip) })) : bricks, turn);
    }
    const whole = this.group(this.held);
    return whole ? groupPiece(whole, this.turn) : singlePiece(tipped(this.held, this.tip), this.turn, this.color);
  }
  /** The pieces of a ready-made model or of one of the child's own. */
  group(held: string): Loose[] | undefined {
    if (held.startsWith('m:')) return MODEL[held.slice(2)]?.bricks;
    if (held.startsWith('s:')) return unpack(this.g.save.stamps.find((s) => s.id === held.slice(2))?.bricks ?? []);
    return undefined;
  }

  pick(held: string) {
    this.putBack();
    if (PART[held]?.base !== (PART[this.held]?.base ?? '')) this.tip = 0;
    this.held = held; this.chosen = 0; this.peek = false; this.tool = 'build'; this.refresh();
  }
  setTool(t: Tool) {
    this.putBack();
    this.tool = t;
    if (t === 'move') this.g.learn('move');
    this.chosen = 0;
    this.peek = false;
    this.warn.visible = false;
    if (t === 'size') this.g.learn('change');
    this.refresh();
  }

  // ---------- Moving what is already built ----------
  /** Pick up a piece, or the whole build around it. */
  private lift(b: Brick): boolean {
    const all = this.whole ? buildAt(this.g.world, b) : [b];
    if (!all) { this.g.audio.play('no'); this.g.hint('This build is too big to carry in one go. Try one piece at a time.'); return false; }
    const other = this.mirror && !this.whole ? this.twinOf(b) : undefined;
    this.twinUp = other;
    this.carry = { bricks: all, turn: 0, tip: 0 };
    for (const x of other ? [...all, other] : all) this.take(x.id);
    this.ghostKey = '';
    this.g.audio.play('pop');
    this.g.ui.build();
    this.onChange?.();
    return true;
  }
  private twinUp?: Brick;
  /** Everything that is in the air, so that a save never loses it. */
  get carried(): Brick[] { return this.carry ? [...this.carry.bricks, ...(this.twinUp ? [this.twinUp] : [])] : []; }
  /** Change of mind: everything goes back exactly where it was. */
  putBack() {
    if (!this.carry) return;
    // In "Build together" the other child may have built there. Then it goes on top.
    const { world } = this.g, back = this.carried;
    if (back.every((b) => world.fits(b))) for (const b of back) this.put(b);
    else {
      const piece = groupPiece(this.carry.bricks, 0), o = cornerOf(this.carry.bricks);
      const at = world.settle(piece, { x: o.x, y: o.y, z: o.z, n: [0, 1, 0], py: o.y + 1, px: o.x + piece.w / 2, pz: o.z + piece.d / 2, dist: 0 });
      if (at) for (const b of piece.items) this.put({ ...b, x: b.x + at.x, y: b.y + at.y, z: b.z + at.z });
    }
    this.carry = null;
    this.twinUp = undefined;
    this.ghostKey = '';
    this.ghost.visible = this.twin.visible = false;
    this.g.ui.build();
    this.onChange?.();
  }
  /** Put down what is being carried. */
  private setDown(hit: Hit | null): boolean {
    const piece = this.piece(), at = hit && this.g.world.settle(piece, hit);
    if (!at) { this.g.audio.play('no'); return false; }
    const add = piece.items.map((b) => ({ ...b, x: b.x + at.x, y: b.y + at.y, z: b.z + at.z })), del = this.carried, twin = !!this.twinUp;
    this.carry = null;
    this.twinUp = undefined;
    this.ghostKey = '';
    this.commit(add, del, twin);
    this.g.audio.play(add.length > 1 ? 'whoosh' : 'snap');
    this.g.ui.build();
    return true;
  }
  /** Start dragging a piece straight out of the world. */
  grab(x: number, y: number): boolean {
    if (this.tool !== 'move') return false;
    if (this.carry) return true;
    const hit = this.eye.castAt(x, y), b = hit && this.g.world.brickAt(hit.x, hit.y, hit.z);
    return !!b && this.lift(b);
  }
  drop(x: number, y: number) {
    const hit = x < 0 && y < 0 ? null : this.eye.castAt(x, y);
    if (!hit || !this.setDown(hit)) this.putBack();
    this.refresh();
  }

  /** The piece that Bigger and Smaller would change: the one in hand, or the one picked with the Size tool. */
  get sizing(): string | null {
    const id = this.tool === 'size' ? this.g.world.bricks.get(this.chosen)?.p : this.tool === 'build' ? this.held : undefined;
    return id && canResize(id) ? id : null;
  }
  grow(how: Resize) {
    const id = this.sizing, next = id && resize(id, how);
    if (!next) return this.g.audio.play('no');
    if (this.tool === 'build') {
      this.held = next;
      this.peek = true;
      this.g.audio.play('turn');
    } else {
      const b = this.g.world.bricks.get(this.chosen)!;
      if (!this.reshape(b, [{ p: next, r: b.r }])) return;
    }
    this.refresh();
    this.g.ui.build();
  }
  /**
   * Turn a piece, tip it or change its size where it stands, in the first of these ways that has room.
   * It says no, and shows why, when something is in the way.
   */
  private reshape(b: Brick, ways: { p: string; r: number }[]): boolean {
    const { world } = this.g, [ow, od] = footprint(PART[b.p], b.r);
    // Grow around the middle first, then towards whichever side has room.
    const spread = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => -i * Math.sign(to - from)).sort((x, y) => Math.abs(x - (from - to) / 2) - Math.abs(y - (from - to) / 2));
    world.remove(b.id);
    let at: Loose | undefined;
    for (const way of ways) {
      const [w, d] = footprint(PART[way.p], way.r), { id: _, ...o } = b;
      for (const dx of spread(ow, w)) for (const dz of spread(od, d)) {
        const to = { ...o, ...way, x: b.x + dx, z: b.z + dz };
        if (!at && world.fits(to) && world.connected(to)) at = to;
      }
    }
    let wall: Brick | undefined;
    const [{ p, r }] = ways, [w, d] = footprint(PART[p], r);
    if (!at) for (let y = b.y; y < b.y + PART[p].h && !wall; y++) for (let x = b.x; x < b.x + w && !wall; x++) for (let z = b.z; z < b.z + d && !wall; z++) wall = world.brickAt(x, y, z);
    world.add(b);
    if (!at) {
      this.g.audio.play('no');
      this.g.hint(`There is no room ${ways.length > 1 ? 'to turn' : 'to grow'}! Take away the pieces that are in the way.`);
      if (wall) {
        const [bw, bd] = footprint(PART[wall.p], wall.r);
        this.box(this.warn, wall.x, wall.y, wall.z, bw, PART[wall.p].h, bd);
      }
      return false;
    }
    this.warn.visible = false;
    const other = this.mirror ? this.twinOf(b) : undefined;
    const [first] = this.commit([at], other ? [b, other] : [b], this.mirror && !!other);
    this.chosen = first.id;
    this.g.audio.play('snap');
    return true;
  }
  setColor(c: number) {
    this.color = c;
    if (PART[this.held]?.feel === 'music') this.g.audio.tune(noteOf(c));
    this.refresh();
  }
  /** Turn the piece in hand, the one being carried, or the one picked with the Change tool. */
  rotate() { this.spin(false); }
  /** Tip a piece onto its next side. */
  tipOver() { this.spin(true); }
  /** Whole builds and models can turn, but they always stand up. */
  get canTip() { return this.carry ? this.carry.bricks.length === 1 : this.tool !== 'build' || !!PART[this.held]; }
  private spin(over: boolean) {
    const { audio } = this.g, step = over ? { tip: 1, turn: 0 } : { tip: 0, turn: 1 };
    if (over && !this.canTip) { audio.play('no'); this.g.hint('A whole build always stands up. Tip one piece at a time.'); return; }
    if (this.carry) {
      this.carry.turn = (this.carry.turn + step.turn) & 3;
      this.carry.tip = (this.carry.tip + step.tip) % TIPS;
    } else if (this.tool === 'build') {
      this.turn = (this.turn + step.turn) & 3;
      this.tip = (this.tip + step.tip) % TIPS;
      this.peek = true;
    } else {
      const b = this.tool === 'size' && this.g.world.bricks.get(this.chosen);
      if (!b) {
        // Nothing is picked yet, so ask which piece.
        audio.play('tap');
        if (this.tool !== 'size') this.setTool('size');
        this.g.hint(this.g.touch ? 'Tap the piece you want to turn!' : 'Click the piece you want to turn!');
        this.g.ui.build();
        this.onChange?.();
        return;
      }
      const { tip } = PART[b.p];
      if (this.reshape(b, over ? [1, 2, 3, 4, 5].map((k) => ({ p: tipped(b.p, tip + k), r: b.r })) : [1, 2, 3].map((k) => ({ p: b.p, r: (b.r + k) & 3 })))) audio.play('turn');
      this.refresh();
      this.g.ui.build();
      return;
    }
    audio.play('turn');
    this.refresh();
  }

  private hit(): Hit | null {
    if (this.pointer) return this.eye.castAt(this.pointer.x, this.pointer.y);
    const at = this.cursor ?? (this.peek && this.tool === 'build' ? this.last ?? { x: Math.round(this.eye.rig.target.x), z: Math.round(this.eye.rig.target.z) } : null);
    return at && this.g.world.cast(at.x + 0.5, TOP, at.z + 0.5, 0, -1, 0);
  }

  aim(x: number, y: number) { this.pointer = { x, y }; this.cursor = null; this.peek = false; this.refresh(); }
  leave() {
    this.pointer = null;
    if (this.cursor) return;
    this.ghost.visible = this.twin.visible = this.frame.visible = false;
    if (this.tool === 'size' || this.carry) this.refresh();
  }

  /** Update the see-through preview, or the outline around the piece a tool would touch. */
  refresh() {
    this.ghost.visible = this.twin.visible = this.frame.visible = false;
    const chosen = this.tool === 'size' && this.g.world.bricks.get(this.chosen);
    if (chosen) { this.outline(chosen); return; }
    const hit = this.hit();
    if (!hit) {
      // On a touch screen there is no pointer to follow, so it hovers over its old place.
      if (this.carry) { const o = cornerOf(this.carry.bricks), piece = this.piece(); this.hover(piece, { x: o.x, y: o.y + 1, z: o.z }, `up${this.carry.turn}|${this.carry.tip}`); }
      return;
    }
    if (this.tool !== 'build' && !this.carry) {
      const b = this.g.world.brickAt(hit.x, hit.y, hit.z);
      if (b && (this.tool === 'stamp' || (this.tool === 'move' && this.whole))) {
        const all = buildAt(this.g.world, b);
        if (all) { const o = cornerOf(all); this.frameBox(o.x, o.y, o.z, o.w, o.h, o.d); }
      } else if (b) this.outline(b);
      return;
    }
    const piece = this.piece();
    const at = this.g.world.settle(piece, hit);
    if (!at) return;
    if (this.pointer) this.last = { x: hit.x, z: hit.z };
    const key = this.carry ? `carry${this.carry.turn}|${this.carry.tip}` : `${this.held}|${this.turn}|${this.tip}|${this.color}`;
    this.hover(piece, at, key);
    if (this.mirror && (!this.carry || this.twinUp)) {
      const key2 = `${key}|${at.x}|${at.y}|${at.z}`;
      if (this.twin.userData.key !== key2) {
        this.twin.userData.key = key2;
        this.twin.clear();
        this.twin.add(looseMeshes(piece.items.map((b) => mirrorOf({ ...b, x: b.x + at.x, y: b.y + at.y, z: b.z + at.z })), { tint: (c) => ghostMats[c], fixed: () => ghostFixed }));
      }
      this.twin.visible = true;
    }
    if (this.cursor || this.carry || this.peek) { this.frameBox(at.x, at.y, at.z, piece.w, piece.h, piece.d); }
  }
  /** Show the see-through pieces somewhere. */
  private hover(piece: Piece, at: { x: number; y: number; z: number }, key: string) {
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      this.ghost.clear();
      this.ghost.add(looseMeshes(piece.items, { tint: (c) => ghostMats[c], fixed: () => ghostFixed }));
    }
    this.ghost.position.set(at.x, at.y / 2, at.z);
    this.ghost.visible = true;
  }
  private outline(b: Brick) {
    const p = PART[b.p], [w, d] = b.r % 2 ? [p.d, p.w] : [p.w, p.d];
    this.frameBox(b.x, b.y, b.z, w, p.h, d);
  }
  private frameBox(x: number, y: number, z: number, w: number, h: number, d: number) { this.box(this.frame, x, y, z, w, h, d); }
  private box(o: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number) {
    o.position.set(x + w / 2, (y + h / 2) / 2, z + d / 2);
    o.scale.set(w + 0.08, h / 2 + 0.08, d + 0.08);
    o.visible = true;
  }

  tap(x: number, y: number) {
    this.pointer = { x, y };
    this.act();
    this.refresh();
  }

  private act() {
    const hit = this.hit(), { world, audio } = this.g;
    if (!hit) return;
    this.warn.visible = false;
    if (this.carry) { this.setDown(hit); return; }
    if (this.tool === 'build') {
      const piece = this.piece();
      const at = world.settle(piece, hit);
      if (!at) return audio.play('no');
      if (world.bricks.size + piece.items.length * (this.mirror ? 2 : 1) > MAX_BRICKS) {
        audio.play('no');
        return this.g.hint('This world is full! Take some pieces away, or start a new world.');
      }
      const whole = this.held.startsWith('m:'), many = piece.items.length > 1;
      const add = piece.items.map((b) => ({ ...b, x: b.x + at.x, y: b.y + at.y, z: b.z + at.z, ...(whole ? { s: 1 as const } : {}) }));
      this.commit(add, [], this.mirror);
      if (!many && PART[add[0].p].feel === 'music') audio.tune(noteOf(add[0].c));
      audio.play(many ? 'whoosh' : 'snap', 1.25 - Math.min(0.5, PART[add[0].p].w * PART[add[0].p].d * 0.04));
      return;
    }
    const b = world.brickAt(hit.x, hit.y, hit.z);
    if (!b) { if (this.tool === 'size') { this.chosen = 0; this.g.ui.build(); } return; }
    const other = this.mirror ? this.twinOf(b) : undefined, both = other ? [b, other] : [b];
    const mid = basePoint(b).setY((b.y + PART[b.p].h / 2) / 2);
    if (this.tool === 'erase') {
      this.commit([], both);
      this.g.bits.burst(mid, [COLOR3[b.c]], 8, 4);
      audio.play('pop');
    } else if (this.tool === 'paint') {
      if (b.c === this.color) return;
      this.commit(both.map((x) => ({ ...x, c: this.color })), both);
      this.g.bits.burst(mid, [COLOR3[this.color]], 6, 3);
      audio.play('paint');
      if (PART[b.p].feel === 'music') audio.tune(noteOf(this.color));
    } else if (this.tool === 'size') {
      // Tapping the same piece again turns it.
      if (this.chosen === b.id) { this.rotate(); return; }
      this.chosen = b.id;
      audio.play('tap');
      this.g.ui.build();
    } else if (this.tool === 'stamp') this.keep(b);
    else if (this.lift(b) && this.g.touch) this.g.learn('drop');
  }

  /** Keep a copy of a whole build, to place again like a stamp. */
  private keep(b: Brick) {
    const { save, audio } = this.g, all = buildAt(this.g.world, b);
    if (!all || all.length < 2) { audio.play('no'); this.g.hint(all ? 'Snap a few pieces together first!' : 'This build is too big to copy.'); return; }
    if (save.stamps.length >= MAX_STAMPS) { audio.play('no'); this.g.hint('Your model box is full! Throw one away to make room.'); return; }
    const o = cornerOf(all), id = Math.random().toString(36).slice(2, 9);
    save.stamps.push({ id, bricks: pack(all.sort((x, y) => x.y - y.y).map((x) => ({ p: x.p, x: x.x - o.x, y: x.y - o.y, z: x.z - o.z, r: x.r, c: x.c }))) });
    this.g.saveSoon();
    audio.play('star');
    this.g.bits.burst(new THREE.Vector3(o.x + o.w / 2, (o.y + o.h) / 2, o.z + o.d / 2), COLOR3, 24, 6);
    this.pick(`s:${id}`);
    this.turn = 0;
    this.g.ui.mine();
    this.g.hint('Saved! Now you can build it again with one tap.');
  }

  /** The matching piece on the other side of the mirror. */
  private twinOf(b: Brick): Brick | undefined {
    const m = mirrorOf(b), o = this.g.world.brickAt(m.x, m.y, m.z);
    const same = (k: 'p' | 'x' | 'y' | 'z') => o?.[k] === m[k];
    if (o && o.id !== b.id && same('p') && same('x') && same('y') && same('z')) return o;
    // Pieces with holes may not fill their own corner.
    return [...this.g.world.bricks.values()].find((q) => q.id !== b.id && q.p === m.p && q.x === m.x && q.y === m.y && q.z === m.z);
  }

  private commit(add: (Loose & { id?: number })[], del: Brick[], mirror = false): Brick[] {
    const ch: Change = { add: [], del };
    for (const b of del) this.take(b.id);
    for (const b of add) ch.add.push(this.put(b, true));
    if (mirror) {
      // The other side is left alone when the whole piece or model does not fit there.
      const twins = add.map(({ id: _, ...b }) => mirrorOf(b));
      if (twins.every((b) => this.g.world.fits(b)) && twins.some((b) => this.g.world.connected(b))) for (const b of twins) ch.add.push(this.put(b, true));
    }
    this.undoList.push(ch);
    if (this.undoList.length > 200) this.undoList.shift();
    this.redoList = [];
    this.changed();
    return ch.add;
  }
  private put(b: Loose & { id?: number }, snap = false): Brick {
    const brick = this.g.world.add(b);
    this.g.view.add(brick, snap);
    return brick;
  }
  private free(b: Brick) { return !this.g.world.bricks.has(b.id) && this.g.world.fits(b); }
  private take(id: number) { this.g.world.remove(id); this.g.view.remove(id); }

  undo() {
    if (this.carry) { this.putBack(); this.g.audio.play('pop'); this.refresh(); return; }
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
    this.putBack();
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
    this.g.stage.setLamps([...this.g.world.bricks.values()].filter((b) => PART[b.p].base === 'lamp').map((b) => basePoint(b)));
  }
  private changed() {
    this.g.copy.changed();
    this.lamps();
    this.g.saveSoon();
    this.checkIdeas();
    this.g.ui.buildState();
    this.onChange?.();
    // Free builds stay free of tips and goals.
    if (this.g.world.bricks.size && !this.g.isFree) this.g.learn('look');
  }

  own(): Brick[] { return [...this.g.world.bricks.values()].filter((b) => !b.s); }

  /** The visitor who is waiting for something. */
  get visitor(): Wish | undefined {
    const left = WISHES.filter((w) => !this.g.save.wishes.includes(w.id));
    return left[this.visit % (left.length || 1)];
  }
  private visit = 0;
  /** Meet someone else. Nobody minds waiting. */
  nextVisitor() { this.visit++; this.g.ui.visitor(); }
  /** A wish that has come true: the visitor says thank you and moves in. */
  private checkWish() {
    const w = this.visitor;
    if (!w || !granted(w, this.own())) return;
    this.g.save.wishes.push(w.id);
    this.g.saveSoon();
    this.g.celebrate();
    this.g.ui.starFly(`${w.name} says: ${w.thanks}`);
    this.g.ui.visitor();
  }

  private checkIdeas() {
    if (this.g.mode !== 'build' || this.g.isFree) return;
    const own = this.own();
    for (const idea of IDEAS) {
      if (this.g.save.ideas.includes(idea.id) || idea.count(own) < idea.goal) continue;
      this.g.save.ideas.push(idea.id);
      this.g.celebrate();
      this.g.ui.starFly(`You did it! ${idea.text}`);
      return;
    }
    this.checkWish();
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
    if (k === 'escape' && this.carry) { this.putBack(); this.refresh(); return true; }
    switch (k) {
      case 'r': this.rotate(); return true;
      case 't': this.tipOver(); return true;
      case 'b': this.setTool('build'); break;
      case 'm': this.setTool('move'); break;
      case 'p': this.setTool('paint'); break;
      case 's': this.setTool('size'); break;
      case 'i': this.flipMirror(); break;
      case ']': this.grow('bigger'); return true;
      case '[': this.grow('smaller'); return true;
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
