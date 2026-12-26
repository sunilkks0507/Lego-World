import { MODELS, type Model } from './models';
import { stickerOf, type Save } from './store';

export const LEVELS = [
  { level: 1, name: 'Easy', need: 0 },
  /** `need` is how many models of the level before have to be finished first. */
  { level: 2, name: 'Medium', need: 3 },
  { level: 3, name: 'Difficult', need: 4 },
] as const;

export const inLevel = (level: number) => MODELS.filter((m) => m.level === level);
/** How many models of a level are finished, guided or copied. */
export const doneIn = (s: Save, level: number) => inLevel(level).filter((m) => stickerOf(s, m.id) > 0).length;
/** Levels open one after the other, or all at once when a grown-up says so. */
export const levelOpen = (s: Save, level: number): boolean =>
  s.allOpen || level <= 1 || (levelOpen(s, level - 1) && doneIn(s, level - 1) >= LEVELS[level - 1].need);
/** How many more models to finish before a level opens. */
export const toGo = (s: Save, level: number) => (levelOpen(s, level) ? 0 : Math.max(1, LEVELS[level - 1].need - doneIn(s, level - 1)));
/** Whatever a child has already started or finished stays open, also in a closed level. */
export const modelOpen = (s: Save, m: Model) => levelOpen(s, m.level) || stickerOf(s, m.id) > 0 || !!s.copies[m.id] || !!s.guides[m.id];

/** Levels that opened since the last time anyone asked. */
export function newLevels(s: Save): number[] {
  const fresh = LEVELS.filter((l) => l.level > 1 && !s.badges.includes(l.level) && levelOpen(s, l.level)).map((l) => l.level);
  // Turning on "every level" is not something to celebrate, so it is not remembered either.
  if (s.allOpen) return [];
  s.badges.push(...fresh);
  return fresh;
}
/** What to build next: first in the same level, then anywhere that is open. */
export function nextModel(s: Save, done: string[], now: Model): Model | undefined {
  const left = MODELS.filter((m) => m.id !== now.id && !done.includes(m.id) && modelOpen(s, m));
  return left.find((m) => m.level === now.level) ?? left[0];
}
