import type { Loose } from './grid';
import { PART, COLORS } from './parts';
import { starterTown } from './models';
import type { PetId } from '../render/pet';

export type ThemeId = 'meadow' | 'beach' | 'snow' | 'moon';
export type WeatherId = 'clear' | 'rain' | 'snow' | 'rainbow';
/** Stored as [part, x, y, z, turn, colour, from a model]. */
export type Row = [string, number, number, number, number, number, 0 | 1];

export interface SavedWorld {
  id: string;
  theme: ThemeId;
  night: boolean;
  weather?: WeatherId;
  /** A free build: an empty platform with no goals, tips or stars. */
  free?: true;
  /** The platform two children share in "Build together". Also free of goals. */
  pair?: true;
  bricks: Row[];
}
export interface Stamp { id: string; bricks: Row[] }
export interface Save {
  v: 1;
  worlds: SavedWorld[];
  current: string;
  /** The last world opened that was not a free build. */
  town: string;
  ideas: string[];
  models: string[];
  /** Models finished in "Copy a model". */
  copied: string[];
  /** Builds in progress in "Copy a model", by model id. */
  copies: Record<string, Row[]>;
  gems: number;
  /** The child's own models, saved as stamps to place again. */
  stamps: Stamp[];
  /** Guided builds that were left before the end: the step, and which of its pieces are placed. */
  guides: Record<string, { step: number; got: number[] }>;
  /** A grown-up opened every level. */
  allOpen: boolean;
  /** Levels that have been celebrated. */
  badges: number[];
  /** Wishes granted to visitors, by id. */
  wishes: string[];
  /** Knock-down rounds won. */
  rounds: number;
  nub: { color: number; hat: number };
  /** The animal that comes along while exploring. Empty for none. */
  pet: PetId | '';
  sound: boolean;
  music: boolean;
  voice: boolean;
  hints: string[];
}

const KEY = 'snapton-save';
export const MAX_WORLDS = 8;
export const MAX_STAMPS = 16;

export const pack = (bricks: Iterable<Loose>): Row[] =>
  [...bricks].map((b) => [b.p, b.x, b.y, b.z, b.r, b.c, b.s ? 1 : 0]);
export const unpack = (rows: Row[]): Loose[] =>
  rows
    .filter((r) => PART[r[0]] && COLORS[r[5]])
    .map(([p, x, y, z, r, c, s]) => (s ? { p, x, y, z, r, c, s: 1 } : { p, x, y, z, r, c }));

export function newWorld(theme: ThemeId, bricks: Loose[] = []): SavedWorld {
  return { id: Math.random().toString(36).slice(2, 9), theme, night: false, bricks: pack(bricks) };
}

export function freshSave(): Save {
  const first = newWorld('meadow', starterTown());
  return {
    v: 1, worlds: [first], current: first.id, town: first.id, ideas: [], models: [], copied: [], copies: {}, gems: 0, stamps: [], guides: {}, allOpen: false, badges: [], wishes: [], rounds: 0,
    nub: { color: 1, hat: 0 }, pet: 'pup', sound: true, music: true, voice: true, hints: [],
  };
}

/** Read a save, filling in anything missing. A damaged save never stops the game from opening. */
export function parseSave(text: string | null): Save {
  const fresh = freshSave();
  if (!text) return fresh;
  try {
    const s = { ...fresh, ...JSON.parse(text) } as Save;
    if (!Array.isArray(s.worlds) || !s.worlds.length) return fresh;
    if (!s.worlds.some((w) => w.id === s.current)) s.current = s.worlds[0].id;
    return s;
  } catch {
    return fresh;
  }
}
export function loadSave(): Save {
  try { return parseSave(localStorage.getItem(KEY)); } catch { return freshSave(); }
}
/** Returns false when the browser would not keep the save, for example when storage is full. */
export function writeSave(s: Save): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}
export const starsOf = (s: Save) => s.ideas.length + s.models.length * 2 + s.copied.length + s.gems + s.wishes.length + s.rounds;
/** The sticker for a model: 0 none yet, 1 finished one way, 2 gold, for both guided and copied. */
export const stickerOf = (s: Save, id: string) => Number(s.models.includes(id)) + Number(s.copied.includes(id));
