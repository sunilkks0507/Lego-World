import { World } from '../core/grid';
import { MODEL, sameBuild, type Model } from '../core/models';
import { pack, unpack } from '../core/store';
import { DifferenceView } from './difference';
import type { Game } from '../game';

/**
 * Copy a model: an empty platform, a finished model to look at, and no instructions.
 * Placing pieces is handled by BuildMode. The close-up of the model is in Viewer.
 */
export class CopyMode {
  model!: Model;
  /** The child's own build, kept apart from their worlds. */
  world = new World();

  private diff: DifferenceView;

  constructor(private g: Game) { this.diff = new DifferenceView(g); }

  /** The pieces that are not placed yet, from the bottom of the model up. */
  needs(): { p: string; c: number; n: number }[] {
    const kinds = new Map<string, { p: string; c: number; n: number }>(), key = (b: { p: string; c: number }) => `${b.p}|${b.c}`;
    for (const { p, c } of this.model.bricks) { const k = key({ p, c }), e = kinds.get(k); if (e) e.n++; else kinds.set(k, { p, c, n: 1 }); }
    for (const b of this.world.bricks.values()) { const e = kinds.get(key(b)); if (e) e.n--; }
    return [...kinds.values()].filter((e) => e.n > 0);
  }

  /** Point out what is still different from the model. */
  check() { this.diff.show([...this.world.bricks.values()], this.model.bricks); }
  /** The hints are only right until the next change. */
  changed() { this.diff.clear(); }
  update(t: number) { this.diff.update(t); }

  /** Open a model, with whatever was already built for it. */
  start(id: string) {
    this.model = MODEL[id];
    this.world.clear();
    for (const b of unpack(this.g.save.copies[id] ?? [])) if (this.world.fits(b)) this.world.add(b);
  }

  save() {
    const all = [...this.world.bricks.values(), ...this.g.build.carried];
    if (all.length) this.g.save.copies[this.model.id] = pack(all.sort((a, b) => a.id - b.id));
    else delete this.g.save.copies[this.model.id];
  }

  look() { this.diff.clear(); this.g.viewer.look(this.model, [this.g.view.group]); }
  /** Zoom out: back to the platform, exactly as it was left. */
  back() {
    if (!this.g.viewer.on) return;
    this.g.viewer.back();
    this.g.build.lamps();
  }

  /** The child decides when it is done. Every finish is a good one, and an exact copy gets an extra cheer. */
  finish() {
    const mine = [...this.world.bricks.values()];
    if (!mine.length) { this.g.audio.play('no'); this.g.hint('Snap some pieces on first!'); return; }
    const exact = sameBuild(mine, this.model.bricks);
    // The star is for a real try, so one lonely brick does not earn it.
    const star = !this.g.save.copied.includes(this.model.id) && mine.length >= this.model.bricks.length / 2;
    if (star) this.g.save.copied.push(this.model.id);
    this.g.saveSoon();
    this.g.celebrate();
    this.g.ui.finished(this.model, mine, exact, star);
  }
}
