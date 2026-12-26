import { COLORS, PART, PARTS, type Group, type Resize } from './core/parts';
import { ICON } from './icons';
import type { Game } from './game';
import type { BuildMode } from './modes/build';
import type { Side } from './modes/together';
import { NATURAL, TABS, button, fillMoves, fillSizes, h, moveBar, sizeBar, type UI } from './ui';

/** Both halves of the "Build together" screen. Each has a small tray and three tools of its own. */
export function pairScreen(ui: UI, g: Game): HTMLElement[] {
  const go = (fn: () => void) => () => { g.audio.play('tap'); fn(); };
  return [
    h('div', { class: 'halves' }, ...g.together.sides.map((s, i) => half(ui, g, s, i))),
    h('header', { class: 'pairbar' },
      button(ICON.home, 'Home', go(() => g.go('home')), 'sq', false),
      button(ICON.play, 'Explore', go(() => g.go('play')), 'sq play', false)),
  ];
}

function half(ui: UI, g: Game, side: Side, n: number): HTMLElement {
  const b = side.build;
  let tab: Group = 'bricks';
  const press = (e: Element, on: boolean) => e.setAttribute('aria-pressed', String(on));
  const colors = h('div', { class: 'colors', role: 'group', 'aria-label': 'Colours' }, ...COLORS.map((c, i) =>
    h('button', { type: 'button', style: `--c:${c.hex}`, 'aria-label': c.name, title: c.name, click: () => { g.audio.play('tap'); b.setColor(i); fill(); } })));
  const kinds = TABS.filter((t): t is typeof t & { id: Group } => t.id !== 'mine' && t.id !== 'gift');
  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Kinds of piece' }, ...kinds.map((t) =>
    h('button', { type: 'button', 'aria-label': t.name, title: t.name, 'data-tab': t.id, click: () => { g.audio.play('tap'); tab = t.id; parts.scrollLeft = 0; fill(); } }, ui.picOf(t.icon, NATURAL[t.icon] ?? 7, 34))));
  const parts = h('div', { class: 'parts' });
  const sizes = sizeBar(() => ({ grow: (how: Resize) => { b.grow(how); mark(); } }) as BuildMode);
  const moves = moveBar(() => b, () => { g.audio.play('tap'); mark(); });
  const tray = h('footer', { class: 'tray' }, sizes, moves, colors, tabs, parts);

  const erase = button(ICON.erase, 'Remove', () => { g.audio.play('tap'); b.setTool(b.tool === 'erase' ? 'build' : 'erase'); mark(); }, 'tool');
  const move = button(ICON.move, 'Move', () => { g.audio.play('tap'); b.setTool(b.tool === 'move' ? 'build' : 'move'); mark(); }, 'tool');
  const undo = button(ICON.undo, 'Undo', () => b.undo(), 'tool');
  const turn = button(ICON.turn, 'Turn', () => b.rotate(), 'tool');

  const tip = button(ICON.tip, 'Tip', () => b.tipOver(), 'tool');
  const mirror = button(ICON.mirror, 'Mirror', () => { b.flipMirror(); mark(); }, 'tool');

  const mark = () => {
    press(mirror, b.mirror);
    fillSizes(sizes, b);
    fillMoves(moves, b);
    press(move, b.tool === 'move');
    [...colors.children].forEach((e, i) => press(e, i === b.color));
    [...tabs.children].forEach((e, i) => press(e, kinds[i].id === tab));
    for (const e of parts.children) press(e, (e as HTMLElement).dataset.id === (PART[b.held]?.base ?? b.held) && b.tool === 'build');
    press(erase, b.tool === 'erase');
    undo.disabled = !b.canUndo;
  };
  const fill = () => {
    parts.replaceChildren(...PARTS.filter((p) => p.group === tab && !p.hidden).map((p) => {
      const e = h('button', { type: 'button', 'aria-label': p.name, title: p.name, 'data-id': p.id }, ui.picOf(p.id, b.color, 54));
      e.addEventListener('pointerdown', (ev) => { b.pick(p.id); mark(); side.input.dragFrom(ev, tray); });
      e.addEventListener('click', () => { b.pick(p.id); mark(); g.audio.play('tap'); });
      return e;
    }));
    mark();
  };
  b.onChange = mark;
  fill();
  return h('section', { class: `half h${n + 1}`, 'aria-label': `Builder ${n + 1}` }, side.pad, h('div', { class: 'side right' }, turn, tip, move, mirror, undo, erase), tray);
}
