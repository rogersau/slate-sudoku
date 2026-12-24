import type { DifficultyTier, GradeResult, SolveStep } from '../engine/types';
import type { ThemeId } from '../themes';

export type EliminationScope = 'row-col' | 'row-col-box' | 'off';
export type EliminationContrast = 'normal' | 'strong';

export interface GameSettings {
  themeId: ThemeId;
  eliminationScope: EliminationScope;
  eliminationContrast: EliminationContrast;
  autoClearNotes: boolean;
  showConflicts: boolean;
  checkMistakes: boolean;
  showTimer: boolean;
  tapToLockDigit: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  themeId: 'slate',
  eliminationScope: 'row-col-box',
  eliminationContrast: 'strong',
  autoClearNotes: true,
  showConflicts: true,
  checkMistakes: false,
  showTimer: true,
  tapToLockDigit: false,
};

export type InteractionState =
  | { kind: 'idle' }
  | { kind: 'cell'; cell: number }
  | { kind: 'inspect'; digit: number }
  | { kind: 'locked'; digit: number };

export interface BoardSnapshot {
  values: number[];
  notes: number[];
  provenElims: number[];
}

export type GameSlot = 'main' | 'daily' | 'practice';

export interface ActiveGame {
  id: string;
  slot: GameSlot;
  puzzle: string;
  solution: string;
  tier: DifficultyTier;
  grade: GradeResult;
  source: 'generated' | 'bank' | 'daily' | 'custom';
  seedLabel?: string;
  given: boolean[];
  values: number[];
  notes: number[]; // Player's personal pencil marks
  provenElims: number[]; // Solver-verified eliminations applied via hints (separate from player notes!)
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
  isUnresolvedFallback?: boolean;
  fallbackCell?: number;
  fallbackDigit?: number;
  message: string;
  title: string;
}

export interface AcademyProgress {
  /** Number of unaided drill completions per technique ID */
  unaidedCounts: Record<string, number>;
  /** Techniques explicitly mastered (>= 2 unaided drills) */
  mastered: string[];
}
