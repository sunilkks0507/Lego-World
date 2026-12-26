import type { Rig } from './render/rig';

export interface PointerTarget {
  /** Show where the piece would go. `null` hides the preview. */
  aim(x: number, y: number): void;
  leave(): void;
  tap(x: number, y: number): void;
  /** Pick up whatever is under the pointer, to drag it somewhere else. False when there is nothing to drag. */
  grab?(x: number, y: number): boolean;
  /** Let go of what `grab` picked up. */
  drop?(x: number, y: number): void;
  /** Takes over zooming when it returns true. */
  zoom?(k: number, x: number, y: number): boolean;
}

/** How far above the fingertip the preview sits, so a hand never hides it. */
const LIFT = 64;
const HOLD_MS = 240;

/**
 * One finger looks around, a tap places, two fingers move and zoom.
 * Press and hold (or drag a piece out of the tray) to aim carefully before letting go.
 */
export class Input {
  /** False while exploring, where dragging only turns the camera. */
  build = true;
  private down = new Map<number, { x: number; y: number; sx: number; sy: number; moved: boolean; touch: boolean; button: number }>();
  private aiming = false;
  private multi = false;
  /** The pointer that is dragging something out of the world, with the lift that keeps it in view. */
  private drag: { id: number; lift: number } | null = null;
  private hold = 0;
  private span = 0;
  private angle = 0;

  constructor(private el: HTMLElement, private rig: Rig, private to: PointerTarget) {
    el.addEventListener('pointerdown', (e) => this.start(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.end(e, true));
    el.addEventListener('pointercancel', (e) => this.end(e, false));
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.down.size) to.leave(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const px = e.deltaMode ? e.deltaY * 30 : e.deltaY;
      const k = Math.exp(Math.max(-120, Math.min(120, px)) * (e.ctrlKey ? 0.01 : 0.0018));
      if (!to.zoom?.(k, e.clientX, e.clientY)) rig.zoom(k);
    }, { passive: false });
    // iPad and iPhone Safari would otherwise zoom the whole page.
    for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (e) => e.preventDefault());
  }

  private start(e: PointerEvent) {
    try { this.el.setPointerCapture(e.pointerId); } catch { /* The pointer has already gone. */ }
    this.down.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, touch: e.pointerType !== 'mouse', button: e.button });
    clearTimeout(this.hold);
    if (this.down.size === 1) {
      this.multi = this.aiming = false;
      if (e.pointerType !== 'mouse' && this.build)
        this.hold = window.setTimeout(() => {
          const p = this.down.get(e.pointerId);
          if (!p || p.moved || this.multi) return;
          this.aiming = true;
          this.to.aim(p.x, p.y - LIFT);
        }, HOLD_MS);
    } else if (!this.drag) {
      this.multi = true;
      if (this.aiming) { this.aiming = false; this.to.leave(); }
      this.measure();
    }
  }

  private measure(): { x: number; y: number } {
    const [a, b] = [...this.down.values()];
    this.span = Math.hypot(a.x - b.x, a.y - b.y);
    this.angle = Math.atan2(b.y - a.y, b.x - a.x);
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private move(e: PointerEvent) {
    const p = this.down.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') this.to.aim(e.clientX, e.clientY); return; }
    if (this.drag?.id === e.pointerId) { p.x = e.clientX; p.y = e.clientY; this.to.aim(p.x, p.y - this.drag.lift); return; }
    if (this.down.size === 2) {
      const span = this.span, angle = this.angle, mid = this.measure();
      p.x = e.clientX; p.y = e.clientY;
      const now = this.measure();
      this.rig.pan(now.x - mid.x, now.y - mid.y);
      const k = span / Math.max(1, this.span);
      if (span > 0 && !this.to.zoom?.(k, now.x, now.y)) this.rig.zoom(k);
      let turn = this.angle - angle;
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      this.rig.yaw += turn;
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < (p.touch ? 10 : 5)) return;
    // The first move decides: a piece under the pointer comes along, anything else turns the camera.
    if (!p.moved && !this.multi && !this.aiming && p.button === 0 && this.build && this.to.grab?.(p.sx, p.sy)) {
      clearTimeout(this.hold);
      p.moved = true;
      this.drag = { id: e.pointerId, lift: p.touch ? LIFT * 0.6 : 0 };
      return;
    }
    p.moved = true;
    p.x = e.clientX; p.y = e.clientY;
    if (this.aiming) { this.to.aim(p.x, p.y - LIFT); return; }
    clearTimeout(this.hold);
    if (this.multi) return;
    if (!p.touch) this.to.leave();
    if (p.button !== 0 || e.shiftKey) this.rig.pan(dx, dy); else this.rig.orbit(dx, dy);
  }

  private end(e: PointerEvent, ok: boolean) {
    const p = this.down.get(e.pointerId);
    if (!p) return;
    this.down.delete(e.pointerId);
    clearTimeout(this.hold);
    if (this.drag?.id === e.pointerId) {
      this.to.drop?.(ok ? p.x : -1, ok ? p.y - this.drag.lift : -1);
      this.drag = null;
      return;
    }
    if (ok && !this.multi) {
      if (this.aiming) this.to.tap(p.x, p.y - LIFT);
      else if (!p.moved && p.button === 0) this.to.tap(p.x, p.y);
    }
    if (p.touch) this.to.leave();
    this.aiming = false;
  }

  /** Follow a finger that started on a tray button and drops the piece into the world. */
  dragFrom(e: PointerEvent, stop: HTMLElement) {
    const id = e.pointerId, lift = e.pointerType === 'mouse' ? 0 : LIFT;
    const off = new AbortController();
    const over = (ev: PointerEvent) => ev.clientY < stop.getBoundingClientRect().top - 4;
    let was = false;
    const o = { signal: off.signal };
    addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== id) return;
      if (over(ev)) { was = true; this.to.aim(ev.clientX, ev.clientY - lift); } else if (was) this.to.leave();
    }, o);
    addEventListener('pointerup', (ev) => {
      if (ev.pointerId !== id) return;
      off.abort();
      if (was && over(ev)) this.to.tap(ev.clientX, ev.clientY - lift);
      if (ev.pointerType !== 'mouse') this.to.leave();
    }, o);
    addEventListener('pointercancel', (ev) => { if (ev.pointerId === id) { off.abort(); this.to.leave(); } }, o);
  }
}
