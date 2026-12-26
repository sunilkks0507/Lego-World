/** All sound is made on the spot, so there is nothing to download. */
export class Audio {
  sound = true;
  music = true;
  private ctx?: AudioContext;
  private out!: GainNode;
  private timer = 0;
  private beat = 0;
  private nextAt = 0;
  private rainGain?: GainNode;
  private hush = 0;

  /** Browsers only allow sound after a touch, click or key press. */
  wake() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.5;
      const soft = this.ctx.createDynamicsCompressor();
      this.out.connect(soft).connect(this.ctx.destination);
      this.timer = window.setInterval(() => this.tick(), 200);
    }
    if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
  }
  pause(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend(); else void this.ctx.resume();
  }

  /** A soft patter that goes on while it rains. */
  rain(on: boolean) {
    if (!this.ctx) return;
    if (!this.rainGain) {
      if (!on) return;
      const c = this.ctx, buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.02 ? 1 : 0.25);
      const s = c.createBufferSource(), f = c.createBiquadFilter();
      s.buffer = buf; s.loop = true;
      f.type = 'lowpass'; f.frequency.value = 2600;
      this.rainGain = c.createGain();
      this.rainGain.gain.value = 0;
      s.connect(f).connect(this.rainGain).connect(this.out);
      s.start();
    }
    this.rainGain.gain.setTargetAtTime(on && this.sound ? 0.09 : 0, this.ctx.currentTime, 0.4);
  }

  private note(freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', slide = 1) {
    const c = this.ctx!;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, at + len);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.out);
    o.start(at);
    o.stop(at + len + 0.02);
  }
  private click(at: number, freq: number, vol: number, len = 0.05) {
    const c = this.ctx!;
    const n = Math.floor(c.sampleRate * len);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
    g.gain.value = vol;
    s.connect(f).connect(g).connect(this.out);
    s.start(at);
  }

  play(name: 'snap' | 'pop' | 'paint' | 'turn' | 'tap' | 'no' | 'star' | 'cheer' | 'jump' | 'boing' | 'gem' | 'throw' | 'crash' | 'splash' | 'whoosh' | 'horn' | 'boom' | 'munch' | 'door', pitch = 1) {
    if (!this.sound || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005;
    const n = (f: number, d: number, len: number, v: number, ty?: OscillatorType, sl?: number) => this.note(f, t + d, len, v, ty, sl);
    switch (name) {
      case 'snap': {
        const f = pitch * (0.96 + Math.random() * 0.08);
        this.click(t, 2600 * f, 0.9, 0.03); this.click(t + 0.045, 1500 * f, 1.1, 0.05);
        n(210 * f, 0.045, 0.09, 0.35, 'triangle', 0.7); break;
      }
      case 'pop': n(320, 0, 0.12, 0.35, 'sine', 2.4); this.click(t, 1800, 0.5, 0.03); break;
      case 'paint': n(520, 0, 0.14, 0.2, 'sine', 1.6); this.click(t, 900, 0.5, 0.12); break;
      case 'turn': this.click(t, 1900, 0.6, 0.03); n(440, 0, 0.07, 0.14, 'triangle'); break;
      case 'tap': n(620, 0, 0.06, 0.16, 'triangle'); break;
      case 'no': n(240, 0, 0.12, 0.2, 'triangle'); n(200, 0.1, 0.16, 0.2, 'triangle'); break;
      case 'star': [659, 784, 1047, 1319].forEach((f, i) => n(f, i * 0.08, 0.4, 0.22, 'triangle')); break;
      case 'cheer': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => { n(f, i * 0.11, 0.45, 0.22, 'triangle'); n(f / 2, i * 0.11, 0.3, 0.12); }); break;
      case 'jump': n(280, 0, 0.18, 0.22, 'sine', 1.9); break;
      case 'boing': n(180, 0, 0.4, 0.4, 'sine', 3.2); n(360, 0.05, 0.3, 0.1, 'triangle', 2); break;
      case 'gem': n(1047 * pitch, 0, 0.16, 0.2, 'triangle'); n(1568 * pitch, 0.07, 0.4, 0.2, 'triangle'); break;
      case 'throw': n(500, 0, 0.2, 0.16, 'sine', 0.5); break;
      case 'crash': for (let i = 0; i < 9; i++) this.click(t + i * 0.035 + Math.random() * 0.03, 900 + Math.random() * 1900, 0.8, 0.05); n(120, 0, 0.25, 0.4, 'triangle', 0.5); break;
      case 'door': n(170, 0, 0.22, 0.12, 'triangle', 1.5); this.click(t + 0.2, 700, 0.4, 0.05); break;
      case 'horn': for (const d of [0, 0.2]) { n(392, d, 0.15, 0.2, 'triangle'); n(494, d, 0.15, 0.2, 'triangle'); } break;
      case 'boom': n(130, 0, 0.3, 0.4, 'sine', 0.4); for (let i = 0; i < 7; i++) this.click(t + 0.05 + Math.random() * 0.4, 2200 + Math.random() * 2500, 0.3, 0.04); break;
      case 'munch': for (let i = 0; i < 4; i++) this.click(t + i * 0.09, 1100 + (i % 2) * 500, 0.8, 0.05); break;
      case 'splash': this.click(t, 700, 1.2, 0.35); this.click(t + 0.08, 1500, 0.6, 0.25); break;
      case 'whoosh': for (let i = 0; i < 6; i++) this.click(t + i * 0.05, 1200 + i * 260, 0.6, 0.04); n(300, 0, 0.35, 0.2, 'sine', 3);
    }
  }

  /** A music tile. The background tune waits, so the child's own song is easy to hear. */
  tune(steps: number) {
    if (!this.sound || !this.ctx) return;
    const t = this.ctx.currentTime + 0.005, f = 261.6 * 2 ** (steps / 12);
    this.hush = t + 4;
    this.note(f, t, 0.9, 0.34, 'triangle');
    this.note(f * 2, t, 0.5, 0.12);
    this.note(f * 4, t, 0.18, 0.05);
  }
  /** An animal's happy little call. */
  pet(freq: number, slide: number) {
    if (!this.sound || !this.ctx) return;
    const t = this.ctx.currentTime + 0.3;
    for (const d of [0, 0.17]) this.note(freq, t + d, 0.13, 0.22, 'triangle', slide);
  }

  /** A gentle tune that never repeats exactly: random steps over four warm chords. */
  private tick() {
    const c = this.ctx!;
    if (!this.music || c.state !== 'running') { this.nextAt = 0; return; }
    if (this.nextAt < c.currentTime) this.nextAt = c.currentTime + 0.05;
    const chords = [[0, 4, 7, 12, 16], [-3, 0, 4, 9, 12], [-7, -3, 0, 5, 9], [-5, -1, 2, 7, 14]];
    while (this.nextAt < c.currentTime + 0.5) {
      const chord = chords[Math.floor(this.beat / 16) % 4];
      const hz = (s: number) => 261.6 * 2 ** (s / 12);
      if (this.nextAt < this.hush) { this.nextAt += 0.27; continue; }
      if (this.beat % 8 === 0) this.note(hz(chord[0] - 12), this.nextAt, 1.6, 0.07, 'sine');
      if (Math.random() < (this.beat % 2 ? 0.28 : 0.62)) this.note(hz(chord[Math.floor(Math.random() * 5)] + 12), this.nextAt, 0.55, 0.035, 'triangle');
      this.beat++;
      this.nextAt += 0.27;
    }
  }
  stop() { clearInterval(this.timer); }
}

let voice: SpeechSynthesisVoice | undefined;
/** Read a hint aloud for children who are not reading yet. */
export function say(text: string, on: boolean) {
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    if (!on) return;
    voice ??= speechSynthesis.getVoices().find((v) => v.lang.startsWith('en') && v.localService);
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? 'en';
    u.rate = 0.95;
    u.pitch = 1.15;
    speechSynthesis.speak(u);
  } catch { /* Speech is a bonus; the text is still on screen. */ }
}
