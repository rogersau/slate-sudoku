import type { DifficultyTier, GradeResult, SolveStep } from '../engine/types';
import type { ThemeId } from '../themes';

export type EliminationScope = 'row-col' | 'row-col-box' | 'off';
export type EliminationDepth = 'subtle' | 'medium' | 'deep';

export interface GameSettings {
  themeId: ThemeId;
  eliminationScope: EliminationScope;
  eliminationDepth: EliminationDepth;
  autoClearNotes: boolean;
  showConflicts: boolean;
  checkMistakes: boolean;
  showTimer: boolean;
  showDifficultyBadge: boolean;
  highlightMatchingNotes: boolean;
  dimOtherDigits: boolean;
  digitFirstLock: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  themeId: 'slate',
  eliminationScope: 'row-col',
  eliminationDepth: 'deep',
  autoClearNotes: true,
  showConflicts: true,
  checkMistakes: false,
  showTimer: true,
  showDifficultyBadge: true,
  highlightMatchingNotes: true,
  dimOtherDigits: true,
  digitFirstLock: false,
};

export interface BoardSnapshot {
  values: number[];
  notes: number[];
}

export interface ActiveGame {
  id: string;
  puzzle: string;
  solution: string;
  tier: DifficultyTier;
  grade: GradeResult;
  source: 'generated' | 'bank' | 'daily' | 'custom';
  seedLabel?: string;
  given: boolean[];
  values: number[];
  notes: number[]; // 9-bit candidate masks per cell
  elapsedSeconds: number;
  hintsUsed: number;
  mistakes: number;
  completed: boolean;
  undoStack: BoardSnapshot[];
}

export interface TierStats {
  played: number;
  won: number;
  bestSeconds: number | null;
  totalSeconds: number;
  currentStreak: number;
  bestStreak: number;
}

export type StatsMap = Record<DifficultyTier, TierStats>;

export type HintStage = 1 | 2 | 3;

export interface ActiveHint {
  step: SolveStep | null;
  stage: HintStage;
  isErrorWarning?: boolean;
  isNightmareFallback?: boolean;
  fallbackCell?: number;
  fallbackDigit?: number;
  message: string;
  title: string;
}
