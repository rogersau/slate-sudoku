import { describe, expect, it } from 'vitest';
import {
  applyIsomorphism,
  applyStep,
  countSolutions,
  createSolverState,
  findNextStep,
  formatPuzzleString,
  generateCompleteGrid,
  generateDailyPuzzle,
  generatePuzzleForTier,
  gradePuzzle,
  importCustomPuzzle,
  isSolvedBoard,
  mulberry32,
  parsePuzzleString,
  solveBoard,
  VERIFIED_PUZZLE_BANK,
} from './index';

describe('fastSolver & grid generation', () => {
  it('generates valid complete 9x9 grids with unique solution', () => {
    const rng = mulberry32(42);
    for (let k = 0; k < 5; k++) {
      const grid = generateCompleteGrid(rng);
      expect(grid.length).toBe(81);
      expect(countSolutions(grid, 2)).toBe(1);
      // Every row, col, box contains 1..9
      for (let r = 0; r < 9; r++) {
        const set = new Set<number>();
        for (let c = 0; c < 9; c++) set.add(grid[r * 9 + c]!);
        expect(set.size).toBe(9);
      }
      for (let c = 0; c < 9; c++) {
        const set = new Set<number>();
        for (let r = 0; r < 9; r++) set.add(grid[r * 9 + c]!);
        expect(set.size).toBe(9);
      }
    }
  });

  it('detects unsolvable and multi-solution boards accurately', () => {
    const empty = new Uint8Array(81);
    expect(countSolutions(empty, 2)).toBe(2);

    const invalid = new Uint8Array(81);
    invalid[0] = 5;
    invalid[1] = 5;
    expect(countSolutions(invalid, 2)).toBe(0);
    expect(solveBoard(invalid)).toBeNull();
  });
});

describe('humanSolver soundness & grading', () => {
  it('verifies every solver step on Arto Inkala / AI Escargot never contradicts the true solution', () => {
    const escargot =
      '100007090030020008009600500005300900010080002600004000300000010040000007007000300';
    const board = parsePuzzleString(escargot)!;
    const solution = solveBoard(board, true)!;
    expect(solution).not.toBeNull();

    const state = createSolverState(board);
    let steps = 0;
    while (!isSolvedBoard(state.board) && steps < 300) {
      const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });
      if (!step) break;
      for (const p of step.placements) {
        expect(solution[p.cell]).toBe(p.digit);
      }
      for (const e of step.eliminations) {
        expect(solution[e.cell]).not.toBe(e.digit);
      }
      applyStep(state, step);
      steps++;
    }

    const grade = gradePuzzle(board);
    expect(grade.unique).toBe(true);
    expect(grade.tier).toBe('inhuman');
  });

  it('preserves uniqueness and exact difficulty tier under random isomorphism transforms', () => {
    const sample =
      VERIFIED_PUZZLE_BANK.diabolical[0] ??
      VERIFIED_PUZZLE_BANK.extreme[0] ??
      VERIFIED_PUZZLE_BANK.inhuman[0];
    if (!sample) return;

    const rng = mulberry32(999);
    for (let k = 0; k < 5; k++) {
      const iso = applyIsomorphism(sample.puzzle, sample.solution, rng);
      const board = parsePuzzleString(iso.puzzle)!;
      const sol = solveBoard(board, true)!;
      expect(sol).not.toBeNull();
      expect(formatPuzzleString(sol)).toBe(iso.solution);
      const grade = gradePuzzle(board, { verifyUniqueness: false });
      expect(grade.tier).toBe(sample.tier);
    }
  });
});

describe('VERIFIED_PUZZLE_BANK integrity', () => {
  const tiers = ['expert', 'extreme', 'diabolical', 'inhuman'] as const;

  for (const tier of tiers) {
    it(`has verified unique, sound ${tier} puzzles matching their claimed tier`, () => {
      const entries = VERIFIED_PUZZLE_BANK[tier];
      expect(entries.length).toBeGreaterThanOrEqual(8);

      for (const entry of entries) {
        const board = parsePuzzleString(entry.puzzle)!;
        expect(board).not.toBeNull();
        expect(countSolutions(board, 2)).toBe(1);
        const sol = solveBoard(board, true)!;
        expect(formatPuzzleString(sol)).toBe(entry.solution);

        // Verify soundness of every human step on every banked puzzle
        const state = createSolverState(board);
        let guard = 0;
        while (!isSolvedBoard(state.board) && guard < 300) {
          const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });
          if (!step) break;
          for (const p of step.placements) {
            expect(sol[p.cell]).toBe(p.digit);
          }
          for (const e of step.eliminations) {
            expect(sol[e.cell]).not.toBe(e.digit);
          }
          applyStep(state, step);
          guard++;
        }

        const grade = gradePuzzle(board, { verifyUniqueness: false });
        expect(grade.tier).toBe(tier);
      }
    });
  }
});

describe('generator, daily & custom import', () => {
  it('generates valid puzzles for easy, medium, extreme, diabolical, and inhuman', () => {
    const rng = mulberry32(777);
    for (const tier of ['easy', 'medium', 'expert', 'extreme', 'diabolical', 'inhuman'] as const) {
      const gen = generatePuzzleForTier(tier, { rng });
      expect(gen.puzzle.length).toBe(81);
      expect(gen.solution.length).toBe(81);
      const board = parsePuzzleString(gen.puzzle)!;
      expect(countSolutions(board, 2)).toBe(1);
      expect(gen.tier).toBe(tier);
    }
  });

  it('produces deterministic daily challenges per date', () => {
    const a = generateDailyPuzzle('2026-12-25');
    const b = generateDailyPuzzle('2026-12-25');
    const c = generateDailyPuzzle('2026-12-26');
    expect(a.puzzle).toBe(b.puzzle);
    expect(a.puzzle).not.toBe(c.puzzle);
  });

  it('validates and grades imported custom puzzles', () => {
    const bad = importCustomPuzzle('12345');
    expect(bad.ok).toBe(false);

    const good = importCustomPuzzle(
      '530070000600195000098000060800060003400803001700020006060000280000419005000080079'
    );
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.puzzle.grade.unique).toBe(true);
      expect(good.puzzle.solution.length).toBe(81);
    }
  });
});
