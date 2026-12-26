import { COLORS, PART, PARTS, resize, type Group, type Resize } from './core/parts';
import { MAX_FILE, addStamps, readWorldFile, worldFile } from './core/backup';
import { WISHES } from './core/wishes';
import { MAX_WORLDS, stickerOf, unpack, type SavedWorld, type ThemeId } from './core/store';
import { IDEAS } from './core/ideas';
import { LEVELS, doneIn, inLevel, levelOpen, modelOpen, newLevels, nextModel, toGo } from './core/levels';
import { MODEL, MODELS, type Model } from './core/models';
import type { Loose } from './core/grid';
import { openSurprise, type Surprise } from './core/surprise';
import { say } from './audio';
import { pairScreen } from './ui-pair';
import { PETS, Pet } from './render/pet';
import { HATS, Nub } from './render/nub';
import { THEMES } from './render/stage';
import { ICON } from './icons';
import type { BuildMode, Tool } from './modes/build';
import type { Game, Mode } from './game';

type Tab = Group | 'mine' | 'need' | 'gift';
export const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'gift', name: 'Surprise', icon: 'gift' },
  { id: 'bricks', name: 'Bricks', icon: 'b22' },
  { id: 'plates', name: 'Plates', icon: 'p22' },
  { id: 'roofs', name: 'Roofs', icon: 'slope2' },
  { id: 'house', name: 'Doors', icon: 'door' },
  { id: 'home', name: 'Furniture', icon: 'sofa' },
  { id: 'wheels', name: 'Wheels', icon: 'wheel3' },
  { id: 'vehicles', name: 'Vehicles', icon: 'windscreen' },
  { id: 'nature', name: 'Nature', icon: 'tree' },
  { id: 'marble', name: 'Marbles', icon: 'mslide' },
  { id: 'fun', name: 'Fun', icon: 'eye' },
  { id: 'mine', name: 'My models', icon: 'm:duck' },
];
const TOOLS: { id: Tool; name: string; icon: string }[] = [
  { id: 'build', name: 'Build', icon: ICON.brick },
  { id: 'move', name: 'Move', icon: ICON.move },
  { id: 'paint', name: 'Paint', icon: ICON.paint },
  { id: 'size', name: 'Change', icon: ICON.size },
  { id: 'erase', name: 'Remove', icon: ICON.erase },
];
/** Pictures of plants and lamps look best in their own colours. */
export const NATURAL: Record<string, number> = { gift: 9, tree: 4, pine: 5, bush: 3, flower: 9, rock: 11, wheel3: 2, windscreen: 0, door: 5, slope2: 0, p22: 3, eye: 8, sofa: 6, mslide: 1 };

/** The preview build runs inside a frame where files cannot be downloaded. */
const CAN_DOWNLOAD = import.meta.env.MODE !== 'single';

export function h(tag: string, attrs: Record<string, string | boolean | ((e: never) => void)> = {}, ...kids: (Node | string)[]): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') e.addEventListener(k, v as unknown as EventListener);
    else if (k === 'html') e.innerHTML = v as string;
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false) e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}
export const button = (icon: string, label: string, click: () => void, cls = '', text = true) => {
  const b = h('button', { type: 'button', class: cls, 'aria-label': label, title: label, click, html: icon });
  if (text) b.append(h('span', {}, label));
  return b as HTMLButtonElement;
};

const STEPS: { how: Resize; name: string; icon: string }[] = [
  { how: 'smaller', name: 'Smaller', icon: ICON.smaller },
  { how: 'bigger', name: 'Bigger', icon: ICON.bigger },
  { how: 'wider', name: 'Wider', icon: ICON.wider },
  { how: 'taller', name: 'Taller', icon: ICON.taller },
];
/** Four buttons that change the size of a piece. They only show up for pieces that have sizes. */
export function sizeBar(of: () => BuildMode): HTMLElement {
  return h('div', { class: 'sizes', role: 'group', 'aria-label': 'Size' }, ...STEPS.map((s) => button(s.icon, s.name, () => of().grow(s.how), 'tool')));
}
export function fillSizes(bar: HTMLElement, b: BuildMode) {
  const id = b.sizing;
  bar.hidden = !id;
  if (id) STEPS.forEach((s, i) => {
    const e = bar.children[i] as HTMLButtonElement;
    e.disabled = !resize(id, s.how);
    // Pieces that only grow evenly have no Wider and Taller.
    e.hidden = i > 1 && !resize(id, 'wider') && !resize(id, 'taller');
  });
}

/** What the Move tool picks up: one piece or a whole build. */
export function moveBar(of: () => BuildMode, done: () => void): HTMLElement {
  const pick = (whole: boolean) => () => { const b = of(); b.putBack(); b.whole = whole; done(); };
  return h('div', { class: 'sizes moves', role: 'group', 'aria-label': 'What to move' }, button(ICON.brick, 'One piece', pick(false), 'tool'), button(ICON.town, 'Whole build', pick(true), 'tool'));
}
export function fillMoves(bar: HTMLElement, b: BuildMode) {
  bar.hidden = b.tool !== 'move';
  [...bar.children].forEach((e, i) => e.setAttribute('aria-pressed', String(b.whole === !!i)));
}

export class UI {
  private root = document.querySelector<HTMLElement>('#ui')!;
  private tab: Tab = 'bricks';
  /** The level that was looked at last. */
  private level = 0;
  private el: Record<string, HTMLElement> = {};
  private bubbleTimer = 0;
  private warned = false;
  /** What came out of the surprise box last. */
  private surprise: Surprise[] = [];

  constructor(private g: Game) {
    // After a tap, let go of the button, so Enter and Space go back to the game.
    this.root.addEventListener('click', (e) => { if (e.detail) (document.activeElement as HTMLElement | null)?.blur(); });
  }

  /** Draw a small picture of pieces, sharp on high-density screens. */
  private pic(items: Loose[], size = 64, turn = 0.6): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(size * Math.min(2, devicePixelRatio || 1));
    c.style.width = c.style.height = `${size}px`;
    this.g.stage.picture(c, items, turn);
    return c;
  }
  picOf(id: string, color: number, size = 60): HTMLCanvasElement {
    if (id.startsWith('m:')) return this.pic(MODEL[id.slice(2)].bricks, size);
    if (id.startsWith('s:')) return this.pic(this.g.build.group(id) ?? [], size);
    return this.pic([{ p: id, x: 0, y: 0, z: 0, r: 0, c: color }], size);
  }

  trayHeight(): number {
    return this.el.tray?.isConnected && !this.g.viewer.on && !this.g.movie.on ? this.el.tray.offsetHeight : 0;
  }

  /** How much of each half the small trays cover. */
  pairTray(): number { return this.root.querySelector<HTMLElement>('.half .tray')?.offsetHeight ?? 0; }

  show(mode: Mode) {
    this.root.replaceChildren();
    document.querySelector('.bubble')?.remove();
    this.root.dataset.mode = mode;
    this.el = {};
    if (mode === 'home') this.home();
    if (mode === 'build' || mode === 'copy') this.buildScreen();
    if (mode === 'guide') this.guideScreen();
    if (mode === 'play') this.playScreen();
    if (mode === 'together') this.root.append(...pairScreen(this, this.g));
    this.measure();
  }

  /** Let the stylesheet keep things clear of the tray, whatever its height. */
  private measure() { document.documentElement.style.setProperty('--tray', `${this.trayHeight()}px`); }

  private starChip(): HTMLElement {
    const n = this.g.stars;
    return h('div', { class: 'stars', role: 'img', 'aria-label': `${n} stars`, html: `${ICON.star}<b>${n}</b>` });
  }
  private back(): HTMLElement { return button(ICON.home, 'Home', () => { this.g.audio.play('tap'); this.g.go('home'); }, 'sq', false); }

  // ---------- Home ----------
  private home() {
    const { g } = this;
    const logo = h('h1', { class: 'logo', 'aria-label': 'Snapton' });
    'SNAPTON'.split('').forEach((c, i) => {
      const t = h('span', { 'aria-hidden': 'true', style: `--c:${COLORS[[8, 6, 4, 2, 1, 9, 5][i]].hex};--i:${i}` }, c);
      logo.append(t);
    });
    const tap = (fn: () => void) => () => { g.audio.wake(); g.audio.play('tap'); fn(); };
    this.root.append(
      h('div', { class: 'home' },
        logo,
        h('div', { class: 'doors' },
          button(ICON.brick, 'Free build', tap(() => g.openFree()), 'big b1'),
          button(ICON.look, 'Copy a model', tap(() => this.modelsDialog('copy')), 'big b4'),
          button(ICON.book, 'Guided builds', tap(() => this.modelsDialog()), 'big b2'),
          button(ICON.town, 'My town', tap(() => g.openTown()), 'big b5'),
          button(ICON.pair, 'Build together', tap(() => g.openPair()), 'big b6'),
          button(ICON.play, 'Explore', tap(() => g.go('play')), 'big b3'),
        ),
        h('div', { class: 'row' },
          button(ICON.globe, 'My worlds', tap(() => this.worldsDialog()), 'mid'),
          this.nubButton(),
          button(ICON.sticker, 'Stickers', tap(() => this.stickersDialog()), 'mid'),
          button(ICON.gear, 'Settings', tap(() => this.settingsDialog()), 'mid'),
        ),
      ),
      h('div', { class: 'corner' }, this.starChip()),
    );
  }
  private nubButton(): HTMLElement {
    return button(`<i class="face" style="--c:${COLORS[this.g.save.nub.color].hex}"></i>`, 'My Nub', () => { this.g.audio.play('tap'); this.nubDialog(); }, 'mid');
  }

  // ---------- Build ----------
  private buildScreen() {
    const { g } = this, b = g.build;
    if (g.mode === 'copy') this.tab = 'need';
    else if (this.tab === 'need') this.tab = 'bricks';
    this.el.idea = h('button', { type: 'button', class: 'idea', click: () => { g.audio.play('tap'); this.ideasDialog(); } });
    const copy = g.mode === 'copy';
    const clear = button(ICON.sweep, 'Clear the platform', () => {
      if (!g.world.bricks.size) return g.audio.play('no');
      const d = this.confirm('Take everything off?', 'Undo can bring it back.', 'Take it off', () => { d.close(); b.clearAll(); }, () => d.close());
    }, 'sq', false);
    const top = h('header', { class: 'top' },
      this.back(), ...(copy || g.isFree ? [clear] : [this.el.idea]), h('i', { class: 'gap' }),
      ...(copy ? [] : [this.skyButton()]),
      button(ICON.movie, 'Build movie', () => this.movie(), 'sq film', false),
      button(ICON.camera, 'Take a picture', () => this.photo(), 'sq', false),
      ...(copy ? [button(ICON.hint, 'What’s different?', () => g.copy.check(), 'sq', false)] : []),
      copy ? button(ICON.check, 'Finished', () => g.copy.finish(), 'go')
        : button(ICON.play, 'Explore', () => { g.audio.play('tap'); g.go('play'); }, 'go'),
    );
    this.el.tools = h('div', { class: 'side left', role: 'group', 'aria-label': 'Tools' },
      ...TOOLS.map((t) => { const e = button(t.icon, t.name, () => { g.audio.play('tap'); b.setTool(t.id); this.build(); }, 'tool'); e.dataset.tool = t.id; return e; }));
    this.el.undo = button(ICON.undo, 'Undo', () => b.undo(), 'tool');
    this.el.redo = button(ICON.redo, 'Redo', () => b.redo(), 'tool');
    this.el.mirror = button(ICON.mirror, 'Mirror', () => { b.flipMirror(); this.build(); }, 'tool');
    this.el.tip = button(ICON.tip, 'Tip', () => b.tipOver(), 'tool');
    const right = h('div', { class: 'side right' }, button(ICON.turn, 'Turn', () => b.rotate(), 'tool turn'), this.el.tip, this.el.mirror, this.el.undo, this.el.redo);
    this.el.sizes = sizeBar(() => b);
    this.el.moves = moveBar(() => b, () => { g.audio.play('tap'); this.build(); });

    this.el.colors = h('div', { class: 'colors', role: 'group', 'aria-label': 'Colours' },
      ...COLORS.map((c, i) => h('button', { type: 'button', style: `--c:${c.hex}`, 'aria-label': c.name, title: c.name, 'data-c': String(i), click: () => { g.audio.play('tap'); b.setColor(i); this.build(true); } })));
    this.el.tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Kinds of piece' },
      ...(copy ? [{ id: 'need' as const, name: 'Needed', icon: `m:${g.copy.model.id}` }, ...TABS.filter((t) => t.id !== 'gift')] : TABS).map((t) => {
        const e = h('button', { type: 'button', 'aria-label': t.name, title: t.name, click: () => { g.audio.play('tap'); this.tab = t.id; this.build(true); } }, this.picOf(t.icon, NATURAL[t.icon] ?? 7, 36), h('span', {}, t.name));
        e.dataset.tab = t.id;
        return e;
      }));
    this.el.parts = h('div', { class: 'parts' });
    this.el.tray = h('footer', { class: 'tray' }, this.el.colors, h('div', { class: 'shelf' }, this.el.tabs, this.el.parts));
    this.root.append(top, this.el.tools, right, this.el.sizes, this.el.moves, this.el.tray);
    if (copy) this.root.append(...this.modelCard(g.copy.model, () => g.copy.look(), () => g.copy.back()));
    if (!copy && !g.isFree) this.visitor();
    if (copy) this.nextNeed(true);
    this.build(true);
    this.buildState();
  }

  private person(color: number, hat: number, px: number): HTMLCanvasElement {
    const c = document.createElement('canvas'), nub = new Nub();
    c.width = c.height = Math.round(px * Math.min(2, devicePixelRatio || 1));
    c.style.width = c.style.height = `${px}px`;
    nub.dress(color, hat);
    this.g.stage.portrait(c, nub.group);
    return c;
  }
  /** The visitor who waits at the top of the screen with a wish. */
  visitor() {
    const { g } = this, w = g.build.visitor;
    this.el.visitor?.remove();
    if (g.mode !== 'build' || g.isFree) return;
    const friends = !w;
    if (friends && !g.save.wishes.length) return;
    const e = h('button', { type: 'button', class: 'visitor', 'aria-label': w ? `${w.name} has a wish` : 'Your friends', click: () => { g.audio.play('tap'); this.wishDialog(); } });
    if (w) e.append(this.person(w.color, w.hat, 60), h('i', {}, '!')); else e.innerHTML = ICON.friend;
    this.el.visitor = e;
    this.root.append(e);
  }
  private wishDialog() {
    const { g } = this, w = g.build.visitor, home = WISHES.filter((x) => g.save.wishes.includes(x.id));
    const kids: HTMLElement[] = [];
    if (w) {
      const needs = w.needs(g.build.own());
      kids.push(h('div', { class: 'wish' }, this.person(w.color, w.hat, 120), h('p', {}, w.text)),
        h('div', { class: 'needs-row' }, ...needs.map(([now, want], i) => {
          const pic = w.show[Math.min(i, w.show.length - 1)], ok = now >= want;
          return h('div', { class: ok ? 'ok' : '' }, this.picOf(pic[0], pic[1], 84), h('b', { html: ok ? ICON.check : '' }, ok ? '' : `${Math.min(now, want)}/${want}`));
        })),
        h('div', { class: 'row' },
          button(ICON.brick, 'Let’s build it', () => { d.close(); g.audio.play('tap'); }, 'mid main'),
          ...(WISHES.length - home.length > 1 ? [button(ICON.turn, 'Someone else', () => { g.audio.play('tap'); g.build.nextVisitor(); this.wishDialog(); }, 'mid')] : [])));
    }
    if (home.length) kids.push(h('h3', {}, 'They live here now'), h('div', { class: 'folk' }, ...home.map((x) => h('figure', {}, this.person(x.color, x.hat, 64), h('figcaption', {}, x.name)))));
    const d = this.dialog(w ? w.name : 'Your friends', 'wishes', ...kids);
    if (w) say(w.text, g.save.voice && g.save.sound);
  }

  /** One button that opens a row of big weather buttons. */
  private skyButton(): HTMLElement {
    const { g } = this;
    const now = () => (g.current.weather === 'rain' ? ICON.rain : g.current.weather === 'snow' ? ICON.snow : g.current.weather === 'rainbow' ? ICON.rainbow : g.current.night ? ICON.moon : ICON.sun);
    const b = button(now(), 'Weather', () => {
      if (!this.opens('weather')) return;
      const pick = (icon: string, label: string, on: () => boolean, fn: () => void) => {
        const e = button(icon, label, () => { fn(); b.innerHTML = now(); mark(); }, 'tool');
        e.dataset.on = '';
        marks.push(() => e.setAttribute('aria-pressed', String(on())));
        return e;
      };
      const marks: (() => void)[] = [], mark = () => marks.forEach((m) => m());
      const is = (w: string) => () => (g.current.weather ?? 'clear') === w;
      this.panel('weather', 'Weather',
        pick(ICON.sun, 'Clear', is('clear'), () => g.setWeather('clear')),
        pick(ICON.rain, 'Rain', is('rain'), () => g.setWeather('rain')),
        pick(ICON.snow, 'Snow', is('snow'), () => g.setWeather('snow')),
        pick(ICON.rainbow, 'Rainbow', is('rainbow'), () => g.setWeather('rainbow')),
        pick(ICON.boom, 'Fireworks', () => false, () => g.fireworks()),
        // It is always night on the moon.
        ...(g.current.theme === 'moon' ? [] : [pick(ICON.moon, 'Night', () => g.current.night, () => g.toggleNight())]));
      mark();
    }, 'sq', false);
    return b;
  }
  /** The weather and animal buttons each open a panel. Only one is open at a time. */
  private opens(name: string): boolean {
    this.g.audio.play('tap');
    document.querySelector('.bubble')?.remove();
    const was = this.el.sky?.isConnected && this.el.sky.dataset.name;
    this.el.sky?.remove();
    return was !== name;
  }
  private panel(name: string, label: string, ...kids: HTMLElement[]) {
    this.el.sky = h('div', { class: 'sky', role: 'group', 'aria-label': label, 'data-name': name }, ...kids);
    this.root.append(this.el.sky);
  }

  /** Choose which animal comes along. */
  private petButton(): HTMLElement {
    const { g } = this;
    return button(ICON.paw, 'Animal friends', () => {
      if (!this.opens('pets')) return;
      const all: HTMLElement[] = [];
      const mark = () => all.forEach((e) => e.setAttribute('aria-pressed', String(e.dataset.pet === g.save.pet)));
      const pet = new Pet();
      for (const p of PETS) {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        pet.set(p.id);
        g.stage.portrait(c, pet.group, 0.8, 0.72);
        all.push(h('button', { type: 'button', class: 'tool', 'aria-label': p.name, title: p.name, 'data-pet': p.id, click: () => { g.play.friend.choose(p.id); mark(); } }, c, h('span', {}, p.name)));
      }
      const none = button(ICON.close, 'Just Nub', () => { g.play.friend.choose(''); mark(); }, 'tool');
      none.dataset.pet = '';
      all.push(none);
      this.panel('pets', 'Animal friends', ...all);
      mark();
    }, 'sq', false);
  }

  private movie() {
    if (!this.g.movie.start()) { this.g.audio.play('no'); this.g.hint('Snap some pieces on first!'); }
  }
  /** While a build movie plays, only its own buttons are on screen. */
  film(on: boolean) {
    const { g } = this;
    document.querySelectorAll('dialog').forEach((d) => d.remove());
    document.querySelector('.bubble')?.remove();
    this.el.sky?.remove();
    this.el.film?.remove();
    this.root.classList.toggle('filming', on);
    if (!on) return;
    this.el.film = h('div', { class: 'reel' },
      ...(g.movie.ended ? [button(ICON.turn, 'Again', () => g.movie.start(), 'mid')] : []),
      button(ICON.brick, 'Back to building', () => { g.audio.play('tap'); g.movie.stop(); }, 'mid main'));
    this.root.append(this.el.film);
  }

  /** The little finished model in the corner, and the controls for seeing it up close. */
  private modelCard(model: Model, look: () => void, back: () => void, cls = 'model'): HTMLElement[] {
    const { g } = this, tap = (fn: () => void) => () => { g.audio.play('tap'); fn(); };
    const card = h('button', { type: 'button', class: `goal ${cls}`, 'aria-label': `See the ${model.name.toLowerCase()} bigger`, click: tap(look) },
      this.pic(model.bricks, cls ? 112 : 104), h('i', { html: ICON.zoomIn }));
    // Scrolling up over the little model opens it too, which is what a mouse user tries first.
    card.addEventListener('wheel', (e) => { e.preventDefault(); if (e.deltaY < 0) look(); }, { passive: false });
    const close = h('div', { class: 'closeup' },
      h('h2', {}, model.name),
      h('div', { class: 'zoom' }, button(ICON.zoomIn, 'Bigger', tap(() => g.rig.zoom(0.78)), 'act'), button(ICON.zoomOut, 'Smaller', tap(() => g.rig.zoom(1.28)), 'act')),
      button(ICON.brick, 'Back to building', tap(back), 'mid main'));
    return [card, close];
  }
  look(on: boolean) {
    this.root.classList.toggle('looking', on);
    document.querySelector('.bubble')?.remove();
  }

  /** Refresh which tool, colour and piece are chosen. `pictures` redraws the tray too. */
  build(pictures = false) {
    if (!this.g.building) return;
    const b = this.g.build;
    const held = PART[b.held];
    const boxed = this.tab === 'need' || (this.tab === 'gift' && this.surprise.some((s) => s.p === b.held));
    if (held && b.tool === 'build' && this.tab !== held.group && !pictures && !boxed) { this.tab = held.group; pictures = true; }
    const mark = (e: Element, on: boolean) => e.setAttribute('aria-pressed', String(on));
    for (const e of this.el.tools.children) mark(e, (e as HTMLElement).dataset.tool === b.tool);
    mark(this.el.mirror, b.mirror);
    (this.el.tip as HTMLButtonElement).disabled = !b.canTip;
    fillSizes(this.el.sizes, b);
    fillMoves(this.el.moves, b);
    for (const e of this.el.colors.children) mark(e, (e as HTMLElement).dataset.c === String(b.color));
    for (const e of this.el.tabs.children) {
      const on = (e as HTMLElement).dataset.tab === this.tab;
      mark(e, on);
      if (on) this.reveal(e, this.el.tabs);
    }
    if (pictures) this.fillParts();
    for (const e of this.el.parts.children) {
      const { id, c } = (e as HTMLElement).dataset;
      const on = c ? id === b.held && c === String(b.color) : id === (held?.base ?? b.held);
      mark(e, on && b.tool === 'build');
      if (on) this.reveal(e, this.el.parts);
    }
  }
  /** Slide a shelf, but only when the chosen button is out of sight. */
  private reveal(e: Element, shelf: HTMLElement) {
    const r = e.getBoundingClientRect(), box = shelf.getBoundingClientRect();
    if (r.left < box.left || r.right > box.right) shelf.scrollLeft += r.left - box.left - box.width / 2 + r.width / 2;
  }

  /** The surprise box: three pieces to start from when nobody knows what to build. */
  private fillSurprise() {
    const { g } = this, b = g.build;
    const open = h('button', { type: 'button', class: this.surprise.length ? 'wide box again' : 'wide box', 'aria-label': 'Open the surprise box', click: () => {
      this.surprise = openSurprise();
      g.audio.play('star');
      b.color = this.surprise[0].c;
      b.pick(this.surprise[0].p);
      this.build(true);
      for (const e of this.el.parts.querySelectorAll('[data-id]')) e.classList.add('out');
    } }, this.picOf('gift', 9, 60), h('span', {}, this.surprise.length ? 'Again!' : 'Open me!'));
    this.el.parts.replaceChildren(open, ...this.surprise.map((s) => {
      const e = h('button', { type: 'button', 'aria-label': `${COLORS[s.c].name} ${PART[s.p].name}`, title: PART[s.p].name, 'data-id': s.p }, this.picOf(s.p, s.c));
      const take = () => { b.color = s.c; b.pick(s.p); this.build(); };
      e.addEventListener('pointerdown', (ev) => { take(); g.input.dragFrom(ev, this.el.tray); });
      e.addEventListener('click', () => { take(); g.audio.play('tap'); });
      return e;
    }));
    this.el.parts.dataset.tab = 'gift';
    this.el.parts.scrollLeft = 0;
  }

  /** Have the next missing piece ready, at the start and when the last one of a kind is placed. */
  private nextNeed(fresh: boolean) {
    const b = this.g.build, [next, ...more] = this.g.copy.needs(), is = (x: { p: string; c: number }) => x.p === b.held && x.c === b.color;
    if (!next || b.tool !== 'build' || [next, ...more].some(is) || !(fresh || this.g.copy.model.bricks.some(is))) return;
    b.color = next.c;
    b.pick(next.p);
  }
  /** In "Copy a model": every piece that is still missing, in the right size and colour. */
  private fillNeeds() {
    const { g } = this, b = g.build, left = g.copy.needs();
    const scroll = this.el.parts.dataset.tab === 'need' ? this.el.parts.scrollLeft : 0;
    this.el.parts.replaceChildren(...left.map(({ p, c, n }) => {
      const name = `${COLORS[c].name} ${PART[p].name}`;
      const e = h('button', { type: 'button', 'aria-label': `${name}, ${n} to place`, title: name, 'data-id': p, 'data-c': String(c) }, this.picOf(p, c), h('b', {}, `×${n}`));
      const take = () => { b.color = c; b.pick(p); this.build(); };
      e.addEventListener('pointerdown', (ev) => { take(); g.input.dragFrom(ev, this.el.tray); });
      e.addEventListener('click', () => { take(); g.audio.play('tap'); });
      return e;
    }));
    if (!left.length) this.el.parts.append(button(ICON.check, 'You used every piece!', () => g.copy.check(), 'wide'));
    this.el.parts.dataset.tab = 'need';
    this.el.parts.scrollLeft = scroll;
  }

  private fillParts() {
    if (this.tab === 'need') { this.fillNeeds(); return; }
    if (this.tab === 'gift') { this.fillSurprise(); return; }
    const { g } = this, b = g.build;
    const ids = this.tab === 'mine' ? [...g.save.stamps.map((x) => `s:${x.id}`).reverse(), ...g.save.models.map((m) => `m:${m}`)] : PARTS.filter((p) => p.group === this.tab && !p.hidden).map((p) => p.id);
    const scroll = this.el.parts.scrollLeft, same = this.el.parts.dataset.tab === this.tab;
    this.el.parts.replaceChildren(...ids.map((id) => {
      const name = id.startsWith('m:') ? MODEL[id.slice(2)].name : id.startsWith('s:') ? 'My own model' : PART[id].name;
      const e = h('button', { type: 'button', 'aria-label': name, title: name, 'data-id': id }, this.picOf(id, b.color));
      e.addEventListener('pointerdown', (ev) => { this.choose(id); g.input.dragFrom(ev, this.el.tray); });
      e.addEventListener('click', () => { this.choose(id); g.audio.play('tap'); });
      return e;
    }));
    if (this.tab === 'mine') this.el.parts.prepend(button(ICON.stamp, 'Copy a build', () => {
      g.audio.play('tap');
      b.setTool('stamp');
      this.build();
      g.hint(g.touch ? 'Now tap a build to keep a copy of it!' : 'Now click a build to keep a copy of it!');
    }, 'wide keep'), ...(b.held.startsWith('s:') ? [button(ICON.bin, 'Throw this one away', () => this.binStamp(b.held.slice(2)), 'bin2', false)] : []));
    if (this.tab === 'mine') this.el.parts.append(button(ICON.plus, ids.length ? 'More' : 'Finish a guided build to get it here', () => { g.audio.play('tap'); this.modelsDialog(); }, ids.length ? '' : 'wide'));
    this.el.parts.dataset.tab = this.tab;
    this.el.parts.scrollLeft = same ? scroll : 0;
  }
  private binStamp(id: string) {
    const { g } = this;
    const d = this.confirm('Throw this model away?', 'Builds you already made with it will stay.', 'Throw away', () => {
      d.close();
      g.save.stamps = g.save.stamps.filter((x) => x.id !== id);
      g.saveSoon();
      g.build.pick('b24');
      g.audio.play('pop');
      this.mine();
    }, () => d.close());
  }
  /** Open the shelf with the child's own and finished models. */
  mine() { this.tab = 'mine'; this.build(true); }
  private choose(id: string) {
    const now = this.g.build.held;
    if ((now === id || PART[now]?.base === id) && this.g.build.tool === 'build') return;
    const bin = id.startsWith('s:') !== now.startsWith('s:');
    this.g.build.pick(id);
    this.build(bin && this.tab === 'mine');
  }

  buildState() {
    if (!this.g.building || !this.el.undo) return;
    const { g } = this;
    if (g.mode === 'copy' && this.tab === 'need') { this.nextNeed(false); this.build(true); }
    (this.el.undo as HTMLButtonElement).disabled = !g.build.canUndo;
    (this.el.redo as HTMLButtonElement).disabled = !g.build.canRedo;
    const next = IDEAS.find((i) => !g.save.ideas.includes(i.id));
    this.el.idea.replaceChildren(h('i', { html: ICON.bulb }));
    if (next) {
      const n = Math.min(next.goal, next.count(g.build.own()));
      this.el.idea.append(h('span', {}, next.text), h('b', {}, `${n}/${next.goal}`));
    } else this.el.idea.append(h('span', {}, 'Every idea done!'));
  }

  // ---------- Guided builds ----------
  private guideScreen() {
    const { g } = this;
    this.el.bar = h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Progress' }, h('i'));
    this.el.count = h('b');
    this.el.part = h('div', { class: 'partname', role: 'status' });
    this.el.again = button(ICON.undo, 'Start again', () => { g.audio.play('tap'); this.confirm('Take it apart and start again?', 'The pieces you placed go back in the box.', 'Start again', () => { this.closeDialogs(); g.guide.again(); }, () => this.closeDialogs()); }, 'sq', false);
    this.el.parts = h('div', { class: 'parts needs' });
    this.el.tray = h('footer', { class: 'tray slim' }, this.el.parts);
    this.root.append(
      h('header', { class: 'top' }, this.back(), this.el.bar, this.el.count, this.el.again), this.el.part,
      ...this.modelCard(g.guide.model, () => g.guide.look(), () => g.viewer.back(), ''),
      this.el.tray,
    );
    this.guide();
  }
  guide() {
    const { g } = this, m = g.guide;
    if (g.mode !== 'guide' || !this.el.bar) return;
    this.el.bar.firstElementChild!.setAttribute('style', `width:${(m.done / m.total) * 100}%`);
    this.el.bar.setAttribute('aria-valuenow', String(Math.round((m.done / m.total) * 100)));
    this.el.count.textContent = `${m.done}/${m.total}`;
    this.el.again.hidden = !m.done || m.finished;
    this.el.part.textContent = m.partName;
    this.el.part.hidden = !m.partName || m.finished;
    if (m.finished) { this.el.tray.classList.add('away'); return; }
    this.el.tray.classList.remove('away');
    this.el.parts.replaceChildren(...m.needs().map(({ kind, b, n }) => {
      const label = `${COLORS[b.c].name} ${PART[b.p].name}, ${n} to place`;
      const e = h('button', { type: 'button', 'aria-label': label, title: `${COLORS[b.c].name} ${PART[b.p].name}`, 'aria-pressed': String(kind === m.held), 'data-id': kind }, this.pic([{ ...b, x: 0, y: 0, z: 0, r: 0 }], 72), h('b', {}, `×${n}`));
      e.addEventListener('click', () => m.pick(kind));
      return e;
    }));
  }
  wiggle(kind: string) {
    const e = [...this.el.parts.children].find((x) => (x as HTMLElement).dataset.id === kind);
    if (!e) return;
    e.classList.remove('wiggle');
    void (e as HTMLElement).offsetWidth;
    e.classList.add('wiggle');
  }
  finished(m: Model, mine: Loose[], exact: boolean, star: boolean) {
    const { g } = this;
    const words = exact ? 'Wow, a perfect match!' : 'Great building!';
    const next = nextModel(g.save, g.save.copied, m), opened = this.newLevel();
    const d = this.dialog(m.name, 'win',
      h('div', { class: 'pair' }, h('figure', {}, this.pic(m.bricks, 140), h('figcaption', {}, 'The model')), h('figure', {}, this.pic(mine.slice(0, 500), 140), h('figcaption', {}, 'Yours'))),
      h('p', { class: 'say' }, words),
      ...(star ? [h('div', { class: 'earned', html: ICON.star, role: 'img', 'aria-label': 'You earned a star' }), this.newSticker(m)] : []),
      ...opened,
      h('div', { class: 'row' },
        button(ICON.brick, 'Keep building', () => d.close(), 'mid main'),
        ...(next ? [button(ICON.look, `Copy the ${next.name.toLowerCase()}`, () => { d.close(); g.go('copy', next.id); }, 'mid')] : [])));
    g.hint(opened.length ? `${words} And a new level is open!` : words);
  }
  /** A banner for the level that this build has just opened, if it did. */
  private newLevel(): HTMLElement[] {
    const { g } = this;
    return newLevels(g.save).map((l) => {
      setTimeout(() => { g.celebrate(); }, 900);
      return button(ICON.star, `${LEVELS[l - 1].name} models are open!`, () => { g.audio.play('star'); this.level = l; this.modelsDialog(g.mode === 'copy' ? 'copy' : 'guide'); }, `mid newlevel lv${l}`);
    });
  }
  win(m: Model, first: boolean) {
    const { g } = this;
    const next = nextModel(g.save, g.save.models, m), opened = this.newLevel();
    const d = this.dialog(m.name, 'win',
      this.pic(m.bricks, 170),
      h('p', { class: 'say' }, m.cheer),
      ...(first ? [h('div', { class: 'earned', html: `${ICON.star}${ICON.star}`, role: 'img', 'aria-label': 'You earned 2 stars' }), this.newSticker(m)] : []),
      ...opened,
      h('div', { class: 'row' },
        button(ICON.brick, 'Put it in my world', () => { d.close(); g.build.held = `m:${m.id}`; g.build.tool = 'build'; this.tab = 'mine'; g.go('build'); }, 'mid main'),
        ...(next ? [button(ICON.book, `Build the ${next.name.toLowerCase()}`, () => { d.close(); g.go('guide', next.id); }, 'mid')] : []),
      ));
    g.audio.play('star');
    g.hint(opened.length ? `${m.cheer} And a new level is open!` : m.cheer);
  }

  // ---------- Sticker book ----------
  private sticker(m: Model, size: number): HTMLElement {
    const c = this.pic(m.bricks, size);
    c.className = ['blank', 'stuck', 'stuck gold'][stickerOf(this.g.save, m.id)];
    return c;
  }
  private newSticker(m: Model): HTMLElement {
    const gold = stickerOf(this.g.save, m.id) === 2;
    return button('', gold ? 'Your sticker is gold now!' : 'New sticker!', () => { this.g.audio.play('tap'); this.stickersDialog(); }, 'mid peel');
  }
  private stickersDialog() {
    const { g } = this, got = MODELS.filter((m) => stickerOf(g.save, m.id)).length;
    const d = this.dialog(`Stickers ${got}/${MODELS.length}`, 'wide', h('div', { class: 'album' }, ...MODELS.map((m) => {
      const n = stickerOf(g.save, m.id), pic = this.sticker(m, 104);
      const e = h('button', { type: 'button', 'aria-label': n ? `${m.name}${n > 1 ? ', gold' : ''}` : `${m.name}, not finished yet. Build it`, click: () => {
        if (!n) { d.close(); g.audio.play('tap'); g.go('guide', m.id); return; }
        // Peel and stick again, just for fun.
        pic.classList.remove('press');
        void pic.offsetWidth;
        pic.classList.add('press');
        g.audio.play('snap');
        say(m.name, g.save.voice && g.save.sound);
      } }, pic, h('span', {}, m.name));
      return e;
    })), h('p', { class: 'note' }, 'Finish a model to get its sticker. Build it both ways, guided and copied, to turn it gold.'));
  }

  // ---------- Explore ----------
  private playScreen() {
    const { g } = this, p = g.play;
    this.el.gems = h('div', { class: 'stars' });
    this.el.fix = button(ICON.magnet, 'Snap it back', () => p.snapBack(), 'mid fix');
    const knob = h('i');
    const stick = h('div', { class: 'stick', 'aria-hidden': 'true' }, knob);
    let id = -1;
    const at = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect(), R = r.width / 2;
      let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
      const n = Math.hypot(x, y);
      if (n > 1) { x /= n; y /= n; }
      p.stick = n < 0.15 ? { x: 0, y: 0 } : { x, y };
      knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
    };
    stick.addEventListener('pointerdown', (e) => { id = e.pointerId; stick.setPointerCapture(id); at(e); });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); });
    for (const n of ['pointerup', 'pointercancel']) stick.addEventListener(n, () => { id = -1; p.stick = { x: 0, y: 0 }; knob.style.transform = ''; });
    const act = (icon: string, label: string, cls: string, fn: () => void, up?: () => void) => {
      const e = button(icon, label, () => {}, cls);
      // Act on press, not release, so jumping feels instant.
      e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); fn(); });
      if (up) for (const n of ['pointerup', 'pointercancel', 'pointerleave']) e.addEventListener(n, up);
      e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') fn(); });
      return e;
    };
    this.el.hop = button(ICON.drive, 'Hop in', () => p.hop(), 'act hop');
    this.el.feed = act(ICON.snack, 'Snack', 'act', () => p.feed());
    this.el.throw = act(ICON.ball, 'Throw', 'act throw', () => p.throwBall());
    this.el.jump = act(ICON.jump, 'Jump', 'act jump', () => { p.drive.up = true; p.jump(); }, () => { p.drive.up = false; });
    this.el.games = button(ICON.target, 'Games', () => { g.audio.play('tap'); this.gamesDialog(); }, 'extra');
    this.el.tins = h('div', { class: 'tins', role: 'status' });
    this.el.marbles = act(ICON.marble, 'Marbles', 'extra', () => p.marbles());
    this.el.light = button(ICON.lamp, 'Light', () => p.toggleLamp(p.lamp), 'extra');
    this.root.append(
      h('header', { class: 'top' }, this.back(), this.el.gems, h('i', { class: 'gap' }), this.petButton(), this.skyButton(), button(ICON.brick, 'Build', () => { g.audio.play('tap'); g.goBuild(); }, 'go')),
      this.el.fix, stick, h('div', { class: 'extras' }, this.el.games, this.el.tins, this.el.marbles, this.el.light),
      h('div', { class: 'acts' }, this.el.hop, this.el.throw, this.el.feed, this.el.jump),
    );
    this.play();
  }
  play() {
    if (this.g.mode !== 'play' || !this.el.gems) return;
    const p = this.g.play;
    this.el.gems.innerHTML = `${ICON.gem}<b>${p.found}/${p.total}</b>`;
    this.el.gems.setAttribute('aria-label', `${p.found} of ${p.total} gems found`);
    this.el.fix.hidden = !p.broken || p.drive.on;
    // The same buttons change their job while driving.
    const d = p.drive, label = (e: HTMLElement, icon: string, text: string) => {
      if (e.title === text) return;
      e.title = text;
      e.setAttribute('aria-label', text);
      e.innerHTML = icon;
      e.append(h('span', {}, text));
    };
    this.el.games.hidden = d.on;
    this.el.tins.hidden = d.on || !p.targets.on;
    this.el.tins.textContent = `${p.targets.down}/${p.targets.total}`;
    this.el.tins.setAttribute('aria-label', `${p.targets.down} of ${p.targets.total} tins are down`);
    this.el.marbles.hidden = d.on || !p.hasMarbles;
    this.el.light.hidden = d.on || !p.lamp;
    this.el.hop.hidden = !d.on && !d.near;
    label(this.el.hop, d.on ? ICON.jump : ICON.drive, d.on ? 'Hop out' : 'Hop in');
    this.el.throw.hidden = d.on;
    this.el.feed.hidden = d.on || !this.g.save.pet;
    this.el.hop.parentElement?.classList.toggle('two', d.on);
    const plane = d.on && d.v.kind === 'plane';
    label(this.el.jump, d.on && !plane ? ICON.horn : ICON.jump, plane ? 'Fly up' : d.on ? 'Beep' : 'Jump');
  }

  /** Which ball to throw, and the knock-down game. */
  private gamesDialog() {
    const { g } = this, p = g.play;
    const balls = h('div', { class: 'balls', role: 'group', 'aria-label': 'Ball' }, ...([['ball', 'Small'], ['big', 'Big'], ['bouncy', 'Bouncy']] as const).map(([id, name]) => {
      const e = h('button', { type: 'button', class: `ball-${id}`, 'aria-pressed': String(p.ballKind === id), click: () => {
        p.ballKind = id;
        g.audio.play(id === 'bouncy' ? 'boing' : 'tap');
        [...balls.children].forEach((x) => x.setAttribute('aria-pressed', String(x === e)));
      } }, h('i'), h('span', {}, name));
      return e;
    }));
    const start = p.targets.on
      ? button(ICON.close, 'Stop knock-down', () => { d.close(); p.targets.stop(); }, 'mid')
      : button(ICON.target, 'Knock them down!', () => { d.close(); p.targets.start(); }, 'mid main');
    const d = this.dialog('Games', 'games', h('h3', {}, 'Pick a ball'), balls, start);
  }

  // ---------- Messages ----------
  bubble(text: string) {
    document.querySelector('.bubble')?.remove();
    const e = h('div', { class: 'bubble', role: 'status', click: () => e.remove() }, h('i', { class: 'face', style: `--c:${COLORS[this.g.save.nub.color].hex}` }), h('p', {}, text));
    document.body.append(e);
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = window.setTimeout(() => e.remove(), 6500);
  }
  starFly(text: string) {
    const hat = HATS.find((x) => x.stars === this.g.stars);
    this.g.hint(hat ? `${text}. New hat for Nub: ${hat.name}!` : text);
    const e = h('div', { class: 'starfly', html: ICON.star, 'aria-hidden': 'true' });
    document.body.append(e);
    setTimeout(() => e.remove(), 1800);
  }
  saveTrouble() {
    if (this.warned) return;
    this.warned = true;
    this.bubble('This browser is not keeping saves, so your world will go away when you close the game.');
  }

  // ---------- Dialogs ----------
  private dialog(title: string, cls: string, ...kids: (Node | string)[]): HTMLDialogElement {
    document.querySelectorAll('dialog').forEach((d) => d.remove());
    this.g.build.leave();
    this.g.play.release();
    const d = h('dialog', { class: cls, 'aria-label': title }) as HTMLDialogElement;
    d.append(h('div', { class: 'head' }, h('h2', {}, title), button(ICON.close, 'Close', () => { this.g.audio.play('tap'); d.close(); }, 'sq', false)), h('div', { class: 'body' }, ...kids));
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
    d.showModal();
    return d;
  }

  private modelsDialog(mode: 'guide' | 'copy' = 'guide') {
    const { g } = this;
    const list = h('div', { class: 'cards' }), note = h('p', { class: 'locknote', role: 'status' });
    // Start with the newest open level that still has something to build.
    this.level ||= [...LEVELS].reverse().find((l) => levelOpen(g.save, l.level) && doneIn(g.save, l.level) < inLevel(l.level).length)?.level ?? 1;
    const tabs = h('div', { class: 'levels', role: 'tablist' }, ...LEVELS.map(({ level, name }) => {
      const all = inLevel(level).length, done = doneIn(g.save, level), open = levelOpen(g.save, level);
      const e = h('button', { type: 'button', role: 'tab', class: `lv${level}`, 'aria-label': `${name}, ${done} of ${all} finished${open ? '' : ', locked'}`, click: () => { g.audio.play('tap'); this.level = level; fill(); } },
        h('b', {}, name), h('div', { class: 'progress' }, h('i', { style: `width:${(done / all) * 100}%` })), h('small', {}, `${done}/${all}`));
      if (!open || done === all) e.append(h('em', { class: open ? 'badge' : 'shut', html: open ? ICON.star : ICON.lock }));
      return e;
    }));
    const fill = () => {
      [...tabs.children].forEach((e, i) => e.setAttribute('aria-selected', String(i + 1 === this.level)));
      const more = toGo(g.save, this.level), before = LEVELS[this.level - 2]?.name.toLowerCase();
      note.hidden = !more;
      const text = this.level === 3 && !levelOpen(g.save, 2) ? 'First open the medium models!' : `Finish ${more} more ${before} ${more === 1 ? 'model' : 'models'} to open these!`;
      note.replaceChildren(h('i', { html: ICON.lock }), text);
      list.replaceChildren(...inLevel(this.level).map((m) => {
        const done = (mode === 'copy' ? g.save.copied : g.save.models).includes(m.id), open = modelOpen(g.save, m);
        const begun = !done && !!(mode === 'copy' ? g.save.copies : g.save.guides)[m.id];
        const e = h('button', { type: 'button', class: `card${done ? ' done' : ''}${open ? '' : ' locked'}`, 'aria-label': `${m.name}, ${m.bricks.length} pieces${done ? ', finished' : begun ? ', started' : ''}${open ? '' : ', locked'}`, click: () => {
          if (!open) { g.audio.play('no'); g.hint(text); return; }
          d.close(); g.audio.play('tap'); g.go(mode, m.id);
        } }, this.pic(m.bricks, 116), h('span', {}, m.name), h('small', { class: 'pieces' }, h('i', { html: ICON.brick }), String(m.bricks.length)));
        if (done) e.append(h('em', { html: ICON.star }));
        else if (!open) e.append(h('em', { class: 'shut', html: ICON.lock }));
        else if (begun) e.append(h('em', { class: 'begun', html: ICON.play }));
        return e;
      }));
    };
    const d = this.dialog(mode === 'copy' ? 'Copy a model' : 'Guided builds', 'wide', tabs, note, list);
    fill();
  }

  private ideasDialog() {
    const own = this.g.build.own();
    this.dialog('Ideas', 'wide', h('div', { class: 'ideas' }, ...IDEAS.map((i) => {
      const done = this.g.save.ideas.includes(i.id);
      const n = done ? i.goal : Math.min(i.goal, i.count(own));
      return h('div', { class: done ? 'done' : '' },
        this.picOf(i.icon, NATURAL[i.icon] ?? 0, 52),
        h('div', {}, h('p', {}, i.text), h('div', { class: 'progress' }, h('i', { style: `width:${(n / i.goal) * 100}%` }))),
        h('span', { class: done ? 'got' : 'want', html: ICON.star, 'aria-label': done ? 'Done' : `${n} of ${i.goal}` }));
    })));
  }

  private worldsDialog() {
    const { g } = this;
    g.saveNow();
    const list = h('div', { class: 'cards worlds' });
    const d = this.dialog('My worlds', 'wide', list, h('h3', {}, 'New world'), h('div', { class: 'themes' },
      ...(Object.keys(THEMES) as ThemeId[]).map((t) => {
        const b = h('button', { type: 'button', style: `--sky:${THEMES[t].skyTop};--sea:${THEMES[t].sea};--land:${THEMES[t].ground}`, click: () => {
          if (!g.createWorld(t)) { g.audio.play('no'); g.hint(`You have ${MAX_WORLDS} worlds already. Throw one away to make room.`); return; }
          d.close(); g.audio.play('whoosh'); g.go('build');
        } }, h('i'), h('span', {}, THEMES[t].name));
        return b;
      })));
    // A copy of a world as a file, to keep it safe or to take it to another device.
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true }) as HTMLInputElement;
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      file.value = '';
      if (f) void this.openFile(f);
    });
    d.querySelector('.body')!.append(h('div', { class: 'row files' }, button(ICON.open, 'Open a saved world', () => { g.audio.play('tap'); file.click(); }, 'mid'), file));
    for (const w of g.save.worlds) {
      const items = unpack(w.bricks).slice(0, 500), t = THEMES[w.theme], name = w.pair ? 'Together' : w.free ? 'Free build' : t.name;
      const card = h('div', { class: w.id === g.save.current ? 'card now' : 'card' },
        h('button', { type: 'button', class: 'open', 'aria-label': `Open ${name}, ${w.bricks.length} pieces`, style: `--sky:${t.skyTop};--land:${t.ground}`, click: () => { d.close(); g.audio.play('tap'); if (w.id !== g.save.current) g.openWorld(w.id); g.goBuild(); } },
          items.length ? this.pic(items, 230) : h('i'), h('span', {}, name)));
      if (CAN_DOWNLOAD && items.length) card.append(button(ICON.save, `Save a copy of ${name}`, () => this.saveFile(w, name), 'sq keepfile', false));
      if (g.save.worlds.length > 1) card.append(button(ICON.bin, `Throw away ${name}`, () => this.confirm(`Throw this ${w.free ? 'free build' : `${t.name.toLowerCase()} world`} away?`, 'You can’t get it back.', 'Throw away', () => { g.deleteWorld(w.id); g.audio.play('pop'); this.worldsDialog(); }, () => this.worldsDialog()), 'sq bin', false));
      list.append(card);
    }
  }
  private saveFile(w: SavedWorld, name: string) {
    const url = URL.createObjectURL(new Blob([worldFile(w, this.g.save.stamps)], { type: 'application/json' }));
    const a = h('a', { href: url, download: `snapton-${name.toLowerCase().replace(/ /g, '-')}.json` }) as HTMLAnchorElement;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    this.g.audio.play('star');
    this.g.hint('Saved a copy! Look in your downloads.');
  }
  /** Open a world from a file as a new world, next to the ones that are already there. */
  async openFile(f: File) {
    const { g } = this, no = (text: string) => { g.audio.play('no'); g.hint(text); };
    if (g.save.worlds.length >= MAX_WORLDS) return no(`You have ${MAX_WORLDS} worlds already. Throw one away to make room.`);
    const got = f.size <= MAX_FILE ? readWorldFile(await f.text().catch(() => '')) : null;
    if (!got) return no('That file is not a Snapton world.');
    g.save.worlds.push(got.world);
    addStamps(g.save, got.stamps);
    g.openWorld(got.world.id);
    this.closeDialogs();
    g.audio.play('whoosh');
    g.goBuild();
    g.hint('Here is your world!');
  }
  private closeDialogs() { document.querySelectorAll('dialog').forEach((d) => (d as HTMLDialogElement).close()); }
  private confirm(title: string, text: string, yes: string, ok: () => void, no: () => void): HTMLDialogElement {
    return this.dialog(title, 'ask', h('p', {}, text), h('div', { class: 'row' }, button(ICON.check, 'Keep it', no, 'mid main'), button(ICON.bin, yes, ok, 'mid')));
  }

  private nubDialog() {
    const { g } = this, stars = g.stars;
    const look = document.createElement('canvas');
    look.width = look.height = 400;
    look.className = 'look';
    const colors = h('div', { class: 'colors' }), hats = h('div', { class: 'hats' });
    const paint = () => {
      const { color, hat } = g.save.nub;
      g.nub.dress(color, hat);
      g.stage.portrait(look, g.nub.group);
      [...colors.children].forEach((e, i) => e.setAttribute('aria-pressed', String(i === color)));
      [...hats.children].forEach((e, i) => e.setAttribute('aria-pressed', String(i === hat)));
      g.saveSoon();
    };
    COLORS.forEach((c, i) => colors.append(h('button', { type: 'button', style: `--c:${c.hex}`, 'aria-label': c.name, title: c.name, click: () => { g.save.nub.color = i; g.audio.play('paint'); paint(); } })));
    HATS.forEach((x, i) => {
      const open = stars >= x.stars;
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      g.nub.dress(1, i);
      g.stage.portrait(c, g.nub.group, 0.86);
      const e = h('button', { type: 'button', 'aria-label': open ? x.name : `${x.name}, needs ${x.stars} stars`, title: x.name, class: open ? '' : 'locked', click: () => {
        if (!open) { g.audio.play('no'); g.hint(`Collect ${x.stars} stars to get the ${x.name.toLowerCase()}.`); return; }
        g.save.nub.hat = i; g.audio.play('snap'); paint();
      } }, c);
      if (!open) e.append(h('b', { html: `${ICON.star}${x.stars}` }));
      hats.append(e);
    });
    const d = this.dialog('My Nub', 'nub', look, h('div', {}, colors, hats));
    paint();
    d.addEventListener('close', () => { if (g.mode === 'home') this.show('home'); });
  }

  private settingsDialog() {
    const { g } = this;
    const row = (icon: string, label: string, key: 'sound' | 'music' | 'voice' | 'allOpen') => {
      const e = h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(g.save[key]), html: icon, click: () => {
        g.save[key] = !g.save[key];
        g.audio.sound = g.save.sound; g.audio.music = g.save.music;
        e.setAttribute('aria-checked', String(g.save[key]));
        g.audio.play('tap');
        g.saveSoon();
      } }, h('span', {}, label), h('i'));
      return e;
    };
    this.dialog('Settings', 'set', row(ICON.sound, 'Sounds', 'sound'), row(ICON.music, 'Music', 'music'), row(ICON.talk, 'Read tips aloud', 'voice'),
      h('details', {}, h('summary', {}, 'For grown-ups'),
        row(ICON.open, 'Open every level', 'allOpen'),
        h('p', {}, 'Snapton has no adverts, no chat, no accounts and nothing to buy. Worlds are saved in this browser on this device only, so clearing the browser’s data deletes them. To keep one safe, open My worlds and save a copy as a file. The same file opens on another device.'),
        h('p', {}, 'On a computer: arrow keys move the piece and Enter places it. R turns, T tips a piece onto its next side, C changes colour, B builds, M moves, P paints, X removes, S picks a placed piece to turn, tip or resize with [ and ], I mirrors, Q and E look around, and Ctrl+Z undoes. When exploring, F throws a ball, E hops in and out of anything that can move, and holding Space flies up. L switches a lamp, M drops a marble, and G gives your animal friend a snack.')));
  }

  private photo() {
    const { g } = this;
    g.build.leave();
    g.audio.play('snap');
    g.stage.inset(0);
    g.draw(0);
    const c = document.createElement('canvas');
    c.width = g.stage.canvas.width; c.height = g.stage.canvas.height;
    c.getContext('2d')!.drawImage(g.stage.canvas, 0, 0);
    g.stage.inset(this.trayHeight());
    const url = c.toDataURL('image/jpeg', 0.92);
    this.dialog('Your picture', 'photo', h('img', { src: url, alt: 'A picture of your world' }),
      h('div', { class: 'row' }, button(ICON.movie, 'Play the movie', () => this.movie(), 'mid'),
        ...(CAN_DOWNLOAD ? [h('a', { class: 'mid main', href: url, download: 'my-snapton-world.jpg' }, 'Save picture')] : [])));
  }
}
