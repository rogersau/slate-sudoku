import { DIFFICULTY_ORDER, type DifficultyTier } from '../engine/types';
import {
  DEFAULT_SETTINGS,
  type ActiveGame,
  type GameSettings,
  type StatsMap,
  type TierStats,
} from '../types/game';

const KEYS = {
  settings: 'slate-sudoku:settings:v1',
  activeGame: 'slate-sudoku:active-game:v1',
  stats: 'slate-sudoku:stats:v1',
  dailyDone: 'slate-sudoku:daily-done:v1',
  usedBank: 'slate-sudoku:used-bank:v1',
  academyMastered: 'slate-sudoku:academy-mastered:v1',
} as const;

function emptyTierStats(): TierStats {
  return {
    played: 0,
    won: 0,
    bestSeconds: null,
    totalSeconds: 0,
    currentStreak: 0,
    bestStreak: 0,
  };
}

export function createEmptyStats(): StatsMap {
  const out = {} as StatsMap;
  for (const t of DIFFICULTY_ORDER) {
    out[t] = emptyTierStats();
  }
  return out;
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadSettings(): GameSettings {
  const saved = safeRead<Partial<GameSettings>>(KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings: GameSettings): void {
  safeWrite(KEYS.settings, settings);
}

export function loadActiveGame(): ActiveGame | null {
  const saved = safeRead<ActiveGame | null>(KEYS.activeGame, null);
  if (!saved || !Array.isArray(saved.values) || saved.values.length !== 81) {
    return null;
  }
  return saved;
}

export function saveActiveGame(game: ActiveGame | null): void {
  if (!game) {
    try {
      localStorage.removeItem(KEYS.activeGame);
    } catch {
      // ignore
    }
    return;
  }
  // Cap persisted undo stack to 60 steps to keep localStorage lightweight
  const trimmed: ActiveGame = {
    ...game,
    undoStack: game.undoStack.slice(-60),
  };
  safeWrite(KEYS.activeGame, trimmed);
}

export function loadStats(): StatsMap {
  const saved = safeRead<Partial<StatsMap>>(KEYS.stats, {});
  const base = createEmptyStats();
  for (const t of DIFFICULTY_ORDER) {
    if (saved[t]) {
      base[t] = { ...emptyTierStats(), ...saved[t] };
    }
  }
  return base;
}

export function saveStats(stats: StatsMap): void {
  safeWrite(KEYS.stats, stats);
}

export function loadDailyCompleted(): string[] {
  return safeRead<string[]>(KEYS.dailyDone, []);
}

export function markDailyCompleted(dateStr: string): string[] {
  const existing = new Set(loadDailyCompleted());
  existing.add(dateStr);
  const list = [...existing].slice(-90);
  safeWrite(KEYS.dailyDone, list);
  return list;
}

export function loadUsedBankIndices(): Partial<Record<DifficultyTier, number[]>> {
  return safeRead<Partial<Record<DifficultyTier, number[]>>>(KEYS.usedBank, {});
}

export function recordUsedBankIndex(tier: DifficultyTier, seedLabel?: string): void {
  if (!seedLabel || !seedLabel.startsWith('seed-')) return;
  const idx = Number(seedLabel.slice(5)) - 1;
  if (!Number.isFinite(idx) || idx < 0) return;
  const map = loadUsedBankIndices();
  const list = new Set(map[tier] ?? []);
  list.add(idx);
  map[tier] = [...list];
  safeWrite(KEYS.usedBank, map);
}

export function loadMasteredLessons(): string[] {
  return safeRead<string[]>(KEYS.academyMastered, []);
}

export function markLessonMastered(techniqueId: string): string[] {
  const set = new Set(loadMasteredLessons());
  set.add(techniqueId);
  const next = [...set];
  safeWrite(KEYS.academyMastered, next);
  return next;
}

