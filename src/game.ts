import * as THREE from 'three';
import { World, type Hit } from './core/grid';
import { loadSave, newWorld, pack, starsOf, unpack, writeSave, MAX_WORLDS, type SavedWorld, type ThemeId, type WeatherId } from './core/store';
import { BrickView, COLOR3 } from './render/bricks';
import { Bits } from './render/bits';
import { Nub } from './render/nub';
import { Rig } from './render/rig';
import { Stage } from './render/stage';
import { Audio, say } from './audio';
import { starterTown } from './core/models';
import { newLevels } from './core/levels';
import { Input } from './input';
import { BuildMode } from './modes/build';
import { CopyMode } from './modes/copy';
import { GuideMode } from './modes/guide';
import { Movie } from './modes/movie';
import { Physics } from './modes/physics';
import { PlayMode } from './modes/play';
import { Together } from './modes/together';
import { Viewer } from './modes/viewer';
import { UI } from './ui';

export type Mode = 'home' | 'build' | 'copy' | 'guide' | 'play' | 'together';

/** Short tips, shown once each, at the moment they help. */
const TIPS = {
  start: ['Tap the ground to snap a piece on!', 'Click the ground to snap a piece on!'],
  look: ['Drag to look around. Pinch to zoom!', 'Drag to look around. Scroll to zoom!'],
  copy: ['Can you build this one? Tap the little model to see it bigger!', 'Can you build this one? Click the little model to see it bigger!'],
  guide: ['Tap the glowing spot to add the piece!', 'Click the glowing spot to add the piece!'],
  play: ['Find the golden gems! Use the stick to walk.', 'Find the golden gems! Walk with the arrow keys and jump with space.'],
  move: ['Drag a piece to a new place!', 'Drag a piece to a new place!'],
  drop: ['Now tap where it should go!', 'Now click where it should go!'],
  change: ['Tap a piece. Then turn it, tip it over or make it bigger!', 'Click a piece. Then turn it, tip it over or make it bigger!'],
  wreck: ['Throw the ball and knock them all down!', 'Press F to throw the ball and knock them all down!'],
  drive: ['You can drive this! Tap Hop in.', 'You can drive this! Press E to hop in.'],
  pet: ['This is your friend! Tap Snack to feed it.', 'This is your friend! Press G to give it a snack.'],
  fix: ['Oops! Tap the magnet to snap it all back.', 'Oops! Press the magnet to snap it all back.'],
} as const;
export type Tip = keyof typeof TIPS;

export class Game {
  save = loadSave();
  /** The bricks on the open world. */
  private town = new World();
  /** The bricks being built with: the open world, or the platform in "Copy a model". */
  world = this.town;
  view = new BrickView();
  bits = new Bits();
  nub = new Nub();
  audio = new Audio();
  mode: Mode = 'home';
  stage: Stage;
  rig: Rig;
  input: Input;
  build: BuildMode;
  guide: GuideMode;
  copy: CopyMode;
  play: PlayMode;
  movie: Movie;
  viewer: Viewer;
  together: Together;
  ui: UI;
  touch = matchMedia('(pointer: coarse)').matches;
  /** Tests draw frames by hand. */
  paused = false;
  private raycaster = new THREE.Raycaster();
  private saving = 0;
  /** The world whose bricks are on the island right now. */
  private loaded = '';
  private last = performance.now();
  private time = 0;
  private home = { yaw: 0.6, x: 24, z: 24, dist: 44, pitch: 0.62 };

  constructor(canvas: HTMLCanvasElement) {
    this.stage = new Stage(canvas);
    this.rig = new Rig(this.stage.camera);
    this.stage.scene.add(this.view.group, this.bits.mesh, this.nub.group);
    this.nub.group.visible = false;
    this.input = new Input(canvas, this.rig, {
      aim: (x, y) => { if (this.building) this.build.aim(x, y); },
      leave: () => this.build.leave(),
      grab: (x, y) => this.building && this.build.grab(x, y),
      drop: (x, y) => this.build.drop(x, y),
      tap: (x, y) => {
        if (this.building) this.build.tap(x, y);
        else if (this.mode === 'guide' && !this.viewer.on) this.guide.tap(x, y);
        else if (this.mode === 'play') this.play.tap(x, y);
      },
      zoom: (k, x, y) => this.viewer.zoom(k, x, y),
    });
    this.viewer = new Viewer(this);
    this.build = new BuildMode(this);
    this.guide = new GuideMode(this);
    this.copy = new CopyMode(this);
    this.play = new PlayMode(this);
    this.movie = new Movie(this);
    this.together = new Together(this);
    this.ui = new UI(this);
    this.audio.sound = this.save.sound;
    this.audio.music = this.save.music;
    // Levels that were earned in an older version are simply open.
    newLevels(this.save);
    this.openWorld(this.save.current);
    this.go('home');
    this.rig.jump();

    addEventListener('pointerdown', (e) => { this.touch = e.pointerType !== 'mouse'; this.audio.wake(); }, true);
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.play.release());
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      this.audio.pause(document.hidden);
      if (document.hidden) { this.saveNow(); say('', false); }
    });
    addEventListener('pagehide', () => this.saveNow());
    requestAnimationFrame(this.frame);
    // The physics engine is large, so let the home screen appear first.
    setTimeout(() => void Physics.load(), 1200);
  }

  get current(): SavedWorld { return this.save.worlds.find((w) => w.id === this.save.current)!; }
  /** True when pieces can be placed freely. */
  get building() { return !this.movie.on && (this.mode === 'build' || (this.mode === 'copy' && !this.viewer.on)); }
  /** Free builds have no goals, tips or stars. */
  get isFree() { return this.mode !== 'copy' && !!this.current.free; }
  get stars() { return starsOf(this.save); }

  go(mode: Mode, model?: string) {
    this.movie.stop();
    if (this.mode === 'build') {
      this.build.exit();
      this.home = { yaw: this.rig.yaw, x: this.rig.target.x, z: this.rig.target.z, dist: this.rig.dist, pitch: this.rig.pitch };
    }
    if (this.mode === 'copy') {
      this.copy.back();
      this.copy.changed();
      this.build.exit();
      this.saveNow();
      this.world = this.town;
      this.sky();
      this.view.show(this.world.bricks.values());
    }
    if (this.mode === 'play') this.play.exit();
    if (this.mode === 'together') this.together.exit();
    if (this.mode === 'guide') { this.guide.exit(); this.view.show(this.world.bricks.values()); }
    const from = this.mode;
    this.mode = mode;
    this.input.build = mode === 'build' || mode === 'copy';
    if (mode !== 'guide' && from !== 'build') {
      this.rig.yaw = this.home.yaw; this.rig.dist = this.home.dist; this.rig.pitch = this.home.pitch;
      this.rig.target.set(this.home.x, 0, this.home.z);
    }
    if (mode === 'home') { this.rig.target.set(24, 1, 20); this.rig.dist = 46; this.rig.pitch = 0.42; }
    if (mode === 'copy') {
      this.copy.start(model!);
      this.world = this.copy.world;
      this.stage.setTheme(this.current.theme, false);
      this.rig.target.set(24, 1, 24); this.rig.yaw = 0.6; this.rig.pitch = 0.62; this.rig.dist = 26;
    }
    if (mode === 'build' || mode === 'home' || mode === 'copy') this.build.enter();
    if (mode === 'guide') this.guide.start(model!);
    if (mode === 'play') this.play.enter();
    if (mode === 'together') this.together.enter();
    this.ui.show(mode);
    if (mode !== 'copy') this.sky();
    this.resize();
    if (mode === 'build' && !this.isFree) this.learn('start');
    if (mode === 'copy') this.learn('copy');
    if (mode === 'guide') this.learn('guide');
    if (mode === 'play') this.learn('play');
  }

  openWorld(id: string) {
    this.saveNow();
    this.save.current = id;
    const w = this.current;
    this.world.clear();
    for (const b of unpack(w.bricks)) if (this.world.fits(b)) this.world.add(b);
    this.loaded = id;
    if (!w.free) this.save.town = id;
    this.sky();
    if (this.mode === 'build' || this.mode === 'home') this.build.enter();
    this.home = { yaw: 0.6, x: 24, z: 24, dist: 40, pitch: 0.62 };
    this.saveSoon();
  }
  createWorld(theme: ThemeId): boolean {
    if (this.save.worlds.length >= MAX_WORLDS) return false;
    const w = newWorld(theme);
    this.save.worlds.push(w);
    this.openWorld(w.id);
    return true;
  }
  /** Free build: the child's own empty platform. It is made the first time, then kept. */
  openFree() {
    let w = this.current.free && !this.current.pair ? this.current : this.save.worlds.find((x) => x.free && !x.pair);
    if (!w) {
      w = { ...newWorld('meadow'), free: true };
      this.save.worlds.push(w);
    }
    if (w.id !== this.save.current) this.openWorld(w.id);
    this.go('build');
  }
  /** Build together: one empty platform shared by two children. */
  openPair() {
    let w = this.save.worlds.find((x) => x.pair);
    if (!w) {
      w = { ...newWorld('meadow'), free: true, pair: true };
      this.save.worlds.push(w);
    }
    if (w.id !== this.save.current) this.openWorld(w.id);
    this.go('together');
  }
  /** Go back to building in whichever way the open world is built. */
  goBuild() { this.go(this.current.pair ? 'together' : 'build'); }
  /** My town: a world with ideas and stars, and a starter town if every other one was thrown away. */
  openTown() {
    let w = this.current.free ? this.save.worlds.find((x) => x.id === this.save.town && !x.free) ?? this.save.worlds.find((x) => !x.free) : this.current;
    if (!w) {
      w = newWorld('meadow', starterTown());
      this.save.worlds.push(w);
    }
    if (w.id !== this.save.current) this.openWorld(w.id);
    this.go('build');
  }
  deleteWorld(id: string) {
    if (this.save.worlds.length < 2) return;
    this.save.worlds = this.save.worlds.filter((w) => w.id !== id);
    if (this.save.current === id) {
      this.loaded = '';
      this.openWorld(this.save.worlds[0].id);
    }
    this.saveNow();
  }
  toggleNight() {
    const w = this.current;
    w.night = !w.night;
    this.sky();
    this.audio.play('tap');
    this.saveSoon();
  }
  setWeather(id: WeatherId) {
    this.current.weather = id;
    this.audio.wake();
    this.audio.play(id === 'rainbow' ? 'star' : 'tap');
    this.sky();
    this.saveSoon();
  }
  /** Show the open world's time of day and weather. */
  sky() {
    const w = this.current, weather = w.weather ?? 'clear';
    this.stage.setTheme(w.theme, w.night, weather);
    this.audio.rain(weather === 'rain' && (this.mode === 'build' || this.mode === 'play'));
  }
  /** A short show over whatever is being built or explored. */
  fireworks() {
    const calm = this.bits.still;
    for (let i = 0; i < (calm ? 3 : 12); i++)
      setTimeout(() => {
        if (this.mode !== 'build' && this.mode !== 'play') return;
        const a = this.rig.yaw + Math.PI + (Math.random() - 0.5) * 1.5, far = 5 + Math.random() * 8, t = this.rig.target;
        const c = COLOR3[[0, 1, 2, 3, 6, 8, 9][i % 7]];
        this.bits.burst(new THREE.Vector3(t.x + Math.sin(a) * far, t.y + 3 + Math.random() * 4, t.z + Math.cos(a) * far), [c, c, COLOR3[2], COLOR3[10]], 58, 9, 0.8);
        this.audio.play('boom');
      }, i * 520);
  }

  saveSoon() { clearTimeout(this.saving); this.saving = window.setTimeout(() => this.saveNow(), 600); }
  saveNow() {
    clearTimeout(this.saving);
    if (this.loaded !== this.save.current) return;
    this.current.bricks = pack([...this.town.bricks.values(), ...(this.mode === 'copy' ? [] : this.build.carried), ...this.together.sides.flatMap((s) => s.build.carried)].sort((a, b) => a.id - b.id));
    if (this.mode === 'copy') this.copy.save();
    if (!writeSave(this.save)) this.ui.saveTrouble();
  }

  hint(text: string) { this.ui.bubble(text); say(text, this.save.voice && this.save.sound); }
  learn(id: Tip) {
    if (this.save.hints.includes(id)) return;
    this.save.hints.push(id);
    this.saveSoon();
    setTimeout(() => { if (!this.viewer.on) this.hint(TIPS[id][this.touch ? 0 : 1]); }, id === 'look' ? 900 : 500);
  }

  celebrate(at?: THREE.Vector3) {
    this.audio.play('cheer');
    const c = at ?? this.rig.target;
    for (let i = 0; i < 4; i++)
      setTimeout(() => this.bits.burst(new THREE.Vector3(c.x + (Math.random() - 0.5) * 8, c.y + 3, c.z + (Math.random() - 0.5) * 8), COLOR3, 34, 9), i * 220);
  }

  rayAt(x: number, y: number): THREE.Raycaster {
    const r = this.stage.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.stage.camera);
    return this.raycaster;
  }
  castAt(x: number, y: number): Hit | null {
    const { origin: o, direction: d } = this.rayAt(x, y).ray;
    return this.world.cast(o.x, o.y, o.z, d.x, d.y, d.z);
  }
  screenOf(p: THREE.Vector3): { x: number; y: number } {
    const r = this.stage.canvas.getBoundingClientRect();
    const v = p.clone().project(this.stage.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  private key(e: KeyboardEvent, down: boolean) {
    this.audio.wake();
    const el = e.target as HTMLElement;
    if (document.querySelector('dialog[open]') || this.mode === 'home' || this.mode === 'together') return;
    // Let Enter and Space press a focused button.
    if (el.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ') && el.matches(':focus-visible')) return;
    if (this.viewer.on && down && (e.key === 'Escape' || e.key === 'Enter')) {
      if (this.mode === 'copy') this.copy.back(); else this.viewer.back();
      return;
    }
    if (this.movie.on) { if (down && e.key === 'Escape') this.movie.stop(); return; }
    let used = false;
    if (this.mode === 'play') used = this.play.key(e, down);
    else if (down && this.building) used = this.build.key(e);
    else if (down && this.mode === 'guide' && !this.viewer.on) used = this.guide.key(e);
    if (!used && down && this.mode !== 'play') {
      const k = e.key.toLowerCase();
      used = true;
      if (k === 'q') this.rig.yaw -= 0.26;
      else if (k === 'e') this.rig.yaw += 0.26;
      else if (k === '+' || k === '=') this.rig.zoom(0.88);
      else if (k === '-') this.rig.zoom(1.14);
      else used = false;
    }
    if (used) e.preventDefault();
  }

  resize() {
    this.stage.resize();
    this.stage.inset(this.ui.trayHeight());
    if (this.mode === 'together') this.together.layout(this.ui.pairTray());
  }

  step(dt: number) {
    this.time += dt;
    if (this.mode === 'home' && !this.bits.still) this.rig.yaw += dt * 0.05;
    if (this.building) this.build.update(this.time);
    if (this.mode === 'copy') this.copy.update(this.time);
    if (this.mode === 'guide') this.guide.update(this.time, dt);
    if (this.mode === 'play') this.play.update(this.time, dt);
    if (this.mode === 'together') this.together.update(this.time, dt);
    this.movie.update(dt);
    // Rain and snow drift slowly for anyone who asked their device for less motion.
    this.stage.weather.update(this.bits.still ? dt * 0.2 : dt, this.rig.target, this.rig.yaw);
    this.view.update(dt);
    this.bits.update(dt);
    this.rig.update(dt, this.mode === 'play' ? this.play.reach : undefined);
  }
  draw(dt: number) {
    if (this.mode === 'together') this.stage.renderPair(dt, this.view.dirty, this.together.views());
    else this.stage.render(dt, this.view.dirty || this.mode === 'play');
    this.view.dirty = false;
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const real = (now - this.last) / 1000;
    this.last = now;
    if (this.paused || document.hidden) return;
    this.step(Math.min(0.05, real));
    this.draw(real);
  };
}
