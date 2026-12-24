import { describe, expect, it } from 'vitest';
import { DRILL_BANK } from '../academy/drillBank';
import { ACADEMY_LESSONS } from '../academy/lessons';
import { computeStepOverlay } from '../components/boardVisuals';
import {
  applyIsomorphism,
  createSolverState,
  findNextStep,
  formatPuzzleString,
  generatePuzzleForTier,
  gradePuzzle,
  mulberry32,
  parsePuzzleString,
  solveBoard,
} from './index';

describe('Astra UX & correctness regression suite', () => {
  it('returns solved exact-tier puzzles for 12/12 deterministic Medium and Hard requests', () => {
    for (const tier of ['medium', 'hard'] as const) {
      for (let seed = 1; seed <= 12; seed++) {
        const gen = generatePuzzleForTier(tier, { rng: mulberry32(seed * 7919) });
        const board = parsePuzzleString(gen.puzzle)!;
        const regrade = gradePuzzle(board, { allowForcingChains: false, verifyUniqueness: true });
        expect(regrade.unique).toBe(true);
        expect(regrade.solved).toBe(true);
        expect(regrade.tier).toBe(tier);
        expect(gen.tier).toBe(tier);
      }
    }
  });

  it('never leaks elimination targets prematurely at Stage 1 or Stage 2 across all 60 drills', () => {
    for (const lesson of ACADEMY_LESSONS) {
      const snaps = DRILL_BANK[lesson.id]!;
      for (const snap of snaps) {
        const state = createSolverState(parsePuzzleString(snap.board)!, Uint16Array.from(snap.cands));
        const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true })!;
        expect(step).not.toBeNull();

        const stage1 = computeStepOverlay(step, 1);
        const stage2 = computeStepOverlay(step, 2);
        const stage3 = computeStepOverlay(step, 3);

        // Stage 1 and 2 must NEVER emit eliminate or place roles or resultCells!
        expect(stage1.resultCells.size).toBe(0);
        expect(stage2.resultCells.size).toBe(0);
        for (const roleMap of [...stage1.candRoles.values(), ...stage2.candRoles.values()]) {
          for (const role of roleMap.values()) {
            expect(role).not.toBe('eliminate');
            expect(role).not.toBe('place');
          }
        }

        // For pure elimination techniques where targets sit outside pattern cells,
        // verify pure elimination cells aren't highlighted as support/evidence in Stage 1/2
        if (
          step.technique === 'pointing' ||
          step.technique === 'claiming' ||
          step.technique === 'x-wing' ||
          step.technique === 'swordfish' ||
          step.technique === 'skyscraper' ||
          step.technique === 'two-string-kite' ||
          step.technique === 'empty-rectangle' ||
          step.technique === 'xy-wing' ||
          step.technique === 'xyz-wing' ||
          step.technique === 'w-wing' ||
          step.technique === 'naked-pair' ||
          step.technique === 'naked-triple'
        ) {
          for (const elim of step.eliminations) {
            expect(stage1.evidenceCells.has(elim.cell)).toBe(false);
            expect(stage1.supportCells.has(elim.cell)).toBe(false);
            expect(stage2.evidenceCells.has(elim.cell)).toBe(false);
            expect(stage2.supportCells.has(elim.cell)).toBe(false);
          }
        }

        // Stage 3 MUST reveal the actual results
        expect(stage3.resultCells.size).toBeGreaterThan(0);
      }
    }
  });

  it('keeps sourcePuzzle and sourceSolution strictly consistent under 180 randomized practice launches', () => {
    const rng = mulberry32(4242);
    let checked = 0;
    for (const lesson of ACADEMY_LESSONS) {
      for (const snap of DRILL_BANK[lesson.id]!) {
        for (let k = 0; k < 3; k++) {
          const transformed = applyIsomorphism(snap.sourcePuzzle, snap.solution, rng);
          const board = parsePuzzleString(transformed.puzzle)!;
          const solved = solveBoard(board, true)!;
          expect(solved).not.toBeNull();
          expect(formatPuzzleString(solved)).toBe(transformed.solution);
          for (let i = 0; i < 81; i++) {
            if (transformed.puzzle[i] !== '0') {
              expect(transformed.puzzle[i]).toBe(transformed.solution[i]);
            }
          }
          checked++;
        }
      }
    }
    expect(checked).toBe(180);
  });

  it('includes concrete deduction traces for Forcing Chain drills', () => {
    const forcingDrills = DRILL_BANK['forcing-chain']!;
    expect(forcingDrills.length).toBeGreaterThanOrEqual(3);
    for (const snap of forcingDrills) {
      const state = createSolverState(parsePuzzleString(snap.board)!, Uint16Array.from(snap.cands));
      const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true })!;
      expect(step.technique).toBe('forcing-chain');
      expect(step.visual?.forcingTrace?.length ?? 0).toBeGreaterThanOrEqual(1);
    }
  });
});
