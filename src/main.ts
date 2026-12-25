import './style.css';
import { Game } from './game';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
try {
  const game = new Game(canvas);
  // Handy for tests and for grown-ups who like the console.
  (window as unknown as { snapton: Game }).snapton = game;
} catch (e) {
  console.error(e);
  document.querySelector<HTMLElement>('#sorry')!.hidden = false;
}

if (import.meta.env.MODE === 'production' && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => { /* The game still works, just not offline. */ });
