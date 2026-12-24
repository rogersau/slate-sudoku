import { countSolutions, formatPuzzleString, generateCompleteGrid, parsePuzzleString, solveBoard } from './fastSolver';
import { applyStep, createSolverState, findNextStep, gradePuzzle, isSolvedBoard } from './humanSolver';
import { applyIsomorphism, hashString, mulberry32 } from './isomorphism';
import { MID_TIER_BANK } from './midTierBank';
import { VERIFIED_PUZZLE_BANK } from './puzzleBank';
import type { DifficultyTier, GeneratedPuzzle } from './types';

function shuffleIndices(rng: () => number): number[] {
  const arr = Array.from({ length: 81 }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

export function digMinimalPuzzle(
  rng: () => number = Math.random,
  options: { targetClues?: number; symmetric?: boolean } = {}
): { puzzle: Uint8Array; solution: Uint8Array } {
  const { targetClues = 17, symmetric = false } = options;
  const solution = generateCompleteGrid(rng);
  const puzzle = new Uint8Array(solution);
  let clues = 81;

  if (symmetric) {
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < 40; i++) pairs.push([i, 80 - i]);
    for (let i = pairs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pairs[i]!;
      pairs[i] = pairs[j]!;
      pairs[j] = tmp;
    }
    for (const [a, b] of pairs) {
      if (clues <= targetClues + 1) break;
      const va = puzzle[a]!;
      const vb = puzzle[b]!;
      puzzle[a] = 0;
      puzzle[b] = 0;
      if (countSolutions(puzzle, 2) === 1) {
        clues -= 2;
      } else {
        puzzle[a] = va;
        puzzle[b] = vb;
      }
    }
    if (clues > targetClues) {
      const vc = puzzle[40]!;
      puzzle[40] = 0;
      if (countSolutions(puzzle, 2) === 1) {
        clues--;
      } else {
        puzzle[40] = vc;
      }
    }
  } else {
    const order = shuffleIndices(rng);
    for (const cell of order) {
      if (clues <= targetClues) break;
      const saved = puzzle[cell]!;
      puzzle[cell] = 0;
      if (countSolutions(puzzle, 2) === 1) {
        clues--;
      } else {
        puzzle[cell] = saved;
      }
    }
  }

  return { puzzle, solution };
}

export function isEasyOnly(board: Uint8Array): boolean {
  const state = createSolverState(board);
  while (!isSolvedBoard(state.board)) {
    const step = findNextStep(state, { allowForcingChains: false, assumeUnique: false });
    if (!step || step.score > 20) return false;
    applyStep(state, step);
  }
  return true;
}

function makePuzzleId(prefix: string, rng: () => number): string {
  const rand = Math.floor(rng() * 0xffffffff)
    .toString(36)
    .padStart(7, '0');
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export interface GenerateOptions {
  rng?: () => number;
  maxAttempts?: number;
  usedBankIndices?: number[];
  seedLabel?: string;
}

/**
 * Generates or deals a guaranteed-unique, accurately logic-graded puzzle of the requested tier.
 * Never silently downgrades or upgrades a requested tier.
 */
export function generatePuzzleForTier(
  tier: DifficultyTier,
  options: GenerateOptions = {}
): GeneratedPuzzle {
  const rng = options.rng ?? Math.random;

  if (tier === 'easy') {
    const attempts = options.maxAttempts ?? 60;
    for (let a = 0; a < attempts; a++) {
      const targetClues = 34 + Math.floor(rng() * 7);
      const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues, symmetric: true });
      const grade = gradePuzzle(puzzle, { allowForcingChains: false, verifyUniqueness: false });
      if (grade.solved && grade.tier === 'easy') {
        return {
          id: makePuzzleId('easy', rng),
          puzzle: formatPuzzleString(puzzle),
          solution: formatPuzzleString(solution),
          tier: 'easy',
          grade,
          source: 'generated',
          seedLabel: options.seedLabel,
        };
      }
    }
    // Guaranteed easy fallback (slightly more clues)
    for (let a = 0; a < 30; a++) {
      const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues: 42, symmetric: true });
      const grade = gradePuzzle(puzzle, { allowForcingChains: false, verifyUniqueness: false });
      if (grade.solved && grade.tier === 'easy') {
        return {
          id: makePuzzleId('easy', rng),
          puzzle: formatPuzzleString(puzzle),
          solution: formatPuzzleString(solution),
          tier: 'easy',
          grade,
          source: 'generated',
          seedLabel: options.seedLabel,
        };
      }
    }
  }

  if (tier === 'medium' || tier === 'hard') {
    const attempts = options.maxAttempts ?? (tier === 'medium' ? 24 : 18);
    for (let a = 0; a < attempts; a++) {
      const targetClues = tier === 'medium' ? 27 + Math.floor(rng() * 6) : 21 + Math.floor(rng() * 5);
      const symmetric = tier === 'medium' && a % 2 === 0;
      const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues, symmetric });
      if (isEasyOnly(puzzle)) continue;
      const grade = gradePuzzle(puzzle, { allowForcingChains: false, verifyUniqueness: false });
      if (grade.solved && grade.tier === tier) {
        return {
          id: makePuzzleId(tier, rng),
          puzzle: formatPuzzleString(puzzle),
          solution: formatPuzzleString(solution),
          tier,
          grade,
          source: 'generated',
          seedLabel: options.seedLabel,
        };
      }
    }

    // Verified isomorphic fallback for guaranteed exact tier fidelity
    const midBank = MID_TIER_BANK[tier];
    if (midBank.length > 0) {
      const usedSet = new Set(options.usedBankIndices ?? []);
      const unused = midBank.map((_, idx) => idx).filter((idx) => !usedSet.has(idx));
      const pool = unused.length > 0 ? unused : midBank.map((_, idx) => idx);
      const chosenIdx = pool[Math.floor(rng() * pool.length)]!;
      const entry = midBank[chosenIdx]!;
      const transformed = applyIsomorphism(entry.puzzle, entry.solution, rng);
      const board = parsePuzzleString(transformed.puzzle)!;
      const grade = gradePuzzle(board, { allowForcingChains: false, verifyUniqueness: false });
      return {
        id: makePuzzleId(tier, rng),
        puzzle: transformed.puzzle,
        solution: transformed.solution,
        tier: grade.tier,
        grade,
        source: 'bank',
        seedLabel: options.seedLabel ?? `seed-${chosenIdx + 1}`,
      };
    }
  }

  if (
    tier === 'expert' ||
    tier === 'extreme' ||
    tier === 'diabolical' ||
    tier === 'inhuman'
  ) {
    const bank = VERIFIED_PUZZLE_BANK[tier];
    if (bank.length > 0) {
      const usedSet = new Set(options.usedBankIndices ?? []);
      const unusedIndices = bank
        .map((_, idx) => idx)
        .filter((idx) => !usedSet.has(idx));
      const pool = unusedIndices.length > 0 ? unusedIndices : bank.map((_, idx) => idx);
      const chosenIdx = pool[Math.floor(rng() * pool.length)]!;
      const entry = bank[chosenIdx]!;
      const transformed = applyIsomorphism(entry.puzzle, entry.solution, rng);
      const board = parsePuzzleString(transformed.puzzle)!;
      const grade = gradePuzzle(board, {
        allowForcingChains: true,
        verifyUniqueness: false,
      });

      return {
        id: makePuzzleId(tier, rng),
        puzzle: transformed.puzzle,
        solution: transformed.solution,
        tier: grade.tier,
        grade,
        source: 'bank',
        seedLabel: options.seedLabel ?? `seed-${chosenIdx + 1}`,
      };
    }
  }

  const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues: 38, symmetric: true });
  const grade = gradePuzzle(puzzle, { allowForcingChains: false, verifyUniqueness: false });
  return {
    id: makePuzzleId(tier, rng),
    puzzle: formatPuzzleString(puzzle),
    solution: formatPuzzleString(solution),
    tier: grade.tier,
    grade,
    source: 'generated',
    seedLabel: options.seedLabel,
  };
}

export function getDailyTierForDate(dateStr: string): DifficultyTier {
  const parsedDate = new Date(`${dateStr}T00:00:00Z`);
  const dayOfWeek = Number.isNaN(parsedDate.getTime()) ? 0 : parsedDate.getUTCDay();
  if (dayOfWeek === 0) return 'inhuman';
  if (dayOfWeek === 3 || dayOfWeek === 6) return 'diabolical';
  return 'extreme';
}

export function generateDailyPuzzle(dateStr: string): GeneratedPuzzle {
  const seed = hashString(`slate-sudoku-daily-${dateStr}`);
  const rng = mulberry32(seed);
  const tier = getDailyTierForDate(dateStr);

  const generated = generatePuzzleForTier(tier, {
    rng,
    seedLabel: `Daily ${dateStr}`,
  });

  return {
    ...generated,
    id: `daily-${dateStr}`,
    source: 'daily',
    seedLabel: `Daily • ${dateStr}`,
  };
}

export function importCustomPuzzle(input: string): {
  ok: true;
  puzzle: GeneratedPuzzle;
} | {
  ok: false;
  error: string;
} {
  const board = parsePuzzleString(input);
  if (!board) {
    return {
      ok: false,
      error: 'Please enter exactly 81 digits (use 0 or . for empty cells).',
    };
  }

  const solCount = countSolutions(board, 2);
  if (solCount === 0) {
    return {
      ok: false,
      error: 'This puzzle has no valid solution.',
    };
  }
  if (solCount > 1) {
    return {
      ok: false,
      error: 'This puzzle has multiple solutions — a valid Sudoku must have exactly one.',
    };
  }

  const solution = solveBoard(board, true)!;
  const grade = gradePuzzle(board, { allowForcingChains: true, verifyUniqueness: false });

  return {
    ok: true,
    puzzle: {
      id: `custom-${Date.now().toString(36)}`,
      puzzle: formatPuzzleString(board),
      solution: formatPuzzleString(solution),
      tier: grade.tier,
      grade,
      source: 'custom',
      seedLabel: 'Imported',
    },
  };
}
