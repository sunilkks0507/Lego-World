import { SIZE, TOP, MAX_BRICKS } from './grid';
import { COLORS, PART } from './parts';
import { MAX_STAMPS, newWorld, type Row, type Save, type SavedWorld, type Stamp, type ThemeId, type WeatherId } from './store';

const THEMES: ThemeId[] = ['meadow', 'beach', 'snow', 'moon'];
const WEATHER: WeatherId[] = ['clear', 'rain', 'snow', 'rainbow'];
/** Far more than a full world needs, so a wrong file is turned away before it is read. */
export const MAX_FILE = 3_000_000;

/** A world as text for a file, together with the child's own models. */
export const worldFile = (w: SavedWorld, stamps: Stamp[]): string =>
  JSON.stringify({ game: 'snapton', version: 1, theme: w.theme, night: w.night, weather: w.weather, free: w.free, bricks: w.bricks, stamps: stamps.map((s) => s.bricks) });

const whole = (v: unknown, below: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < below;
/** Keep only rows that are real pieces inside the island. */
function rows(list: unknown): Row[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_BRICKS)
    .filter((r) => Array.isArray(r) && typeof r[0] === 'string' && Object.hasOwn(PART, r[0]) && whole(r[1], SIZE) && whole(r[2], TOP) && whole(r[3], SIZE) && whole(r[4], 4) && whole(r[5], COLORS.length))
    .map((r): Row => [r[0], r[1], r[2], r[3], r[4], r[5], r[6] ? 1 : 0]);
}
/** Read a world file. Null when it is not one, or is damaged. The file never replaces a world: it becomes a new one. */
export function readWorldFile(text: string): { world: SavedWorld; stamps: Row[][] } | null {
  if (text.length > MAX_FILE) return null;
  try {
    const f = JSON.parse(text);
    if (f?.game !== 'snapton' || !Array.isArray(f.bricks)) return null;
    const bricks = rows(f.bricks);
    if (f.bricks.length && !bricks.length) return null;
    const world: SavedWorld = { ...newWorld(THEMES.includes(f.theme) ? f.theme : 'meadow'), night: f.night === true, bricks };
    if (WEATHER.includes(f.weather)) world.weather = f.weather;
    if (f.free === true) world.free = true;
    return { world, stamps: (Array.isArray(f.stamps) ? f.stamps : []).slice(0, MAX_STAMPS).map(rows).filter((s: Row[]) => s.length) };
  } catch {
    return null;
  }
}
/** Add stamps that are not there yet, as long as there is room. */
export function addStamps(save: Save, stamps: Row[][]) {
  const have = new Set(save.stamps.map((s) => JSON.stringify(s.bricks)));
  for (const bricks of stamps) {
    if (save.stamps.length >= MAX_STAMPS || have.has(JSON.stringify(bricks))) continue;
    save.stamps.push({ id: Math.random().toString(36).slice(2, 9), bricks });
  }
}
