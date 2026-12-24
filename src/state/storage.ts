import { DIFFICULTY_ORDER, type DifficultyTier } from '../engine/types';
import {
  DEFAULT_SETTINGS,
  type AcademyProgress,
  type ActiveGame,
  type GameSettings,
  type GameSlot,
  type StatsMap,
  type TierStats,
} from '../types/game';

const KEYS = {
  settings: 'slate-sudoku:settings:v2',
  settingsLegacy: 'slate-sudoku:settings:v1',
  mainGame: 'slate-sudoku:active-game:v1',
  dailyGame: 'slate-sudoku:daily-game:v1',
  stats: 'slate-sudoku:stats:v1',
  dailyDone: 'slate-sudoku:daily-done:v1',
  usedBank: 'slate-sudoku:used-bank:v1',
  lastTier: 'slate-sudoku:last-tier:v1',
  academyProgress: 'slate-sudoku:academy-progress:v2',
  academyMasteredLegacy: 'slate-sudoku:academy-mastered:v1',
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
    // Ignore quota errors cleanly
  }
}

function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function loadSettings(): GameSettings {
  const v2 = safeRead<Partial<GameSettings> | null>(KEYS.settings, null);
  if (v2) return { ...DEFAULT_SETTINGS, ...v2 };
  // Gentle migration from v1 settings
  const v1 = safeRead<Record<string, unknown> | null>(KEYS.settingsLegacy, null);
  if (v1) {
    return {
      ...DEFAULT_SETTINGS,
      themeId: (v1.themeId as GameSettings['themeId']) ?? DEFAULT_SETTINGS.themeId,
      autoClearNotes: typeof v1.autoClearNotes === 'boolean' ? v1.autoClearNotes : DEFAULT_SETTINGS.autoClearNotes,
      showConflicts: typeof v1.showConflicts === 'boolean' ? v1.showConflicts : DEFAULT_SETTINGS.showConflicts,
      checkMistakes: typeof v1.checkMistakes === 'boolean' ? v1.checkMistakes : DEFAULT_SETTINGS.checkMistakes,
      showTimer: typeof v1.showTimer === 'boolean' ? v1.showTimer : DEFAULT_SETTINGS.showTimer,
      tapToLockDigit: typeof v1.digitFirstLock === 'boolean' ? v1.digitFirstLock : DEFAULT_SETTINGS.tapToLockDigit,
    };
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: GameSettings): void {
  safeWrite(KEYS.settings, settings);
}

function hydrateGame(raw: ActiveGame | null, fallbackSlot: GameSlot): ActiveGame | null {
  if (!raw || !Array.isArray(raw.values) || raw.values.length !== 81) return null;
  if (raw.completed) return null; // Never auto-reopen an already-completed game!
  return {
    ...raw,
    slot: raw.slot ?? fallbackSlot,
    provenElims:
      Array.isArray(raw.provenElims) && raw.provenElims.length === 81
        ? raw.provenElims
        : new Array<number>(81).fill(0),
    undoStack: Array.isArray(raw.undoStack)
      ? raw.undoStack.map((snap) => ({
          values: snap.values,
          notes: snap.notes,
          provenElims:
            Array.isArray(snap.provenElims) && snap.provenElims.length === 81
              ? snap.provenElims
              : new Array<number>(81).fill(0),
        }))
      : [],
  };
}

export function loadSavedGame(slot: 'main' | 'daily' = 'main'): ActiveGame | null {
  const key = slot === 'daily' ? KEYS.dailyGame : KEYS.mainGame;
  const saved = safeRead<ActiveGame | null>(key, null);
  return hydrateGame(saved, slot);
}

export function saveGameSlot(game: ActiveGame | null, slot: 'main' | 'daily' = 'main'): void {
  const key = slot === 'daily' ? KEYS.dailyGame : KEYS.mainGame;
  if (!game || game.completed) {
    safeRemove(key);
    return;
  }
  const trimmed: ActiveGame = {
    ...game,
    undoStack: game.undoStack.slice(-60),
  };
  safeWrite(key, trimmed);
}

export function loadLastDifficulty(): DifficultyTier | null {
  return safeRead<DifficultyTier | null>(KEYS.lastTier, null);
}

export function saveLastDifficulty(tier: DifficultyTier): void {
  safeWrite(KEYS.lastTier, tier);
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

export function loadAcademyProgress(): AcademyProgress {
  const saved = safeRead<AcademyProgress | null>(KEYS.academyProgress, null);
  if (saved && saved.unaidedCounts && Array.isArray(saved.mastered)) {
    return saved;
  }
  const legacy = safeRead<string[]>(KEYS.academyMasteredLegacy, []);
  const counts: Record<string, number> = {};
  for (const id of legacy) counts[id] = 2;
  return { unaidedCounts: counts, mastered: legacy };
}

export function recordUnaidedDrillSuccess(techniqueId: string): AcademyProgress {
  const cur = loadAcademyProgress();
  const nextCount = (cur.unaidedCounts[techniqueId] ?? 0) + 1;
  const nextCounts = { ...cur.unaidedCounts, [techniqueId]: nextCount };
  const masteredSet = new Set(cur.mastered);
  if (nextCount >= 2) {
    masteredSet.add(techniqueId);
  }
  const next: AcademyProgress = {
    unaidedCounts: nextCounts,
    mastered: [...masteredSet],
  };
  safeWrite(KEYS.academyProgress, next);
  return next;
}
