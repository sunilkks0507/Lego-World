import { World } from '../core/grid';
import { MODEL, sameBuild, type Model } from '../core/models';
import { pack, unpack } from '../core/store';
import type { Game } from '../game';

/**
 * Copy a model: an empty platform, a finished model to look at, and no instructions.
 * Placing pieces is handled by BuildMode. The close-up of the model is in Viewer.
 */
export class CopyMode {
  model!: Model;
  /** The child's own build, kept apart from their worlds. */
  world = new World();

  constructor(private g: Game) {}

  /** Open a model, with whatever was already built for it. */
  start(id: string) {
    this.model = MODEL[id];
    this.world.clear();
    for (const b of unpack(this.g.save.copies[id] ?? [])) if (this.world.fits(b)) this.world.add(b);
  }

  save() {
    if (this.world.bricks.size) this.g.save.copies[this.model.id] = pack([...this.world.bricks.values()].sort((a, b) => a.id - b.id));
    else delete this.g.save.copies[this.model.id];
  }

  look() { this.g.viewer.look(this.model, [this.g.view.group]); }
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
