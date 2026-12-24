import { describe, expect, it } from 'vitest';
import {
  applyStep,
  bit,
  createSolverState,
  findNextStep,
  parsePuzzleString,
  solveBoard,
} from './index';

describe('specific human techniques & step descriptions', () => {
  it('identifies Full House and Hidden/Naked Singles on standard easy boards', () => {
    const easy =
      '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
    const board = parsePuzzleString(easy)!;
    const sol = solveBoard(board, true)!;
    const state = createSolverState(board);

    let steps = 0;
    let sawHiddenOrNaked = false;
    while (steps < 100) {
      const step = findNextStep(state);
      if (!step) break;
      if (step.technique === 'hidden-single' || step.technique === 'naked-single') {
        sawHiddenOrNaked = true;
      }
      for (const p of step.placements) {
        expect(sol[p.cell]).toBe(p.digit);
      }
      applyStep(state, step);
      steps++;
    }
    expect(sawHiddenOrNaked).toBe(true);
    expect(Array.from(state.board)).toEqual(Array.from(sol));
  });

  it('detects a pure X-Wing elimination cleanly', () => {
    // Construct a synthetic candidate state where digit 5 has an exact X-Wing in rows 1 & 7, cols 2 & 6,
    // and an extra candidate 5 in row 4 col 2 (should be eliminated), while ensuring no singles/pairs/triples fire first.
    const board = new Uint8Array(81);
    const cands = new Uint16Array(81).fill(0x1ff); // all 9 candidates everywhere
    const b5 = bit(5);

    // Clear 5 from all of rows 1 and 7 except cols 2 and 6
    for (let c = 0; c < 9; c++) {
      if (c !== 2 && c !== 6) {
        cands[1 * 9 + c]! &= ~b5;
        cands[7 * 9 + c]! &= ~b5;
      }
    }
    // Keep 5 in cols 2 & 6 on row 4 so there is an elimination target
    // Ensure no locked candidates or subsets exist on other digits (all other digits appear in all 9 cells of every unit)
    const state = createSolverState(board, cands);
    const step = findNextStep(state, { allowForcingChains: false, assumeUnique: false });

    expect(step).not.toBeNull();
    expect(step!.technique).toBe('x-wing');
    expect(step!.digit).toBe(5);
    expect(step!.eliminations.some((e) => e.cell === 4 * 9 + 2 && e.digit === 5)).toBe(true);
    expect(step!.eliminations.some((e) => e.cell === 4 * 9 + 6 && e.digit === 5)).toBe(true);
  });

  it('detects a pure XY-Wing elimination cleanly', () => {
    const board = new Uint8Array(81);
    const cands = new Uint16Array(81).fill(0x1ff);
    // Pivot R1C1 (cell 0) = {1, 2}
    // Pincer1 R1C5 (cell 4) = {1, 3}
    // Pincer2 R5C1 (cell 36) = {2, 3}
    // Target R5C5 (cell 40) sees both pincers -> must eliminate 3!
    // Give pivot/pincers exact bivalue masks; all other cells have all 9 candidates so no singles/pairs/fish fire.
    cands[0] = bit(1) | bit(2);
    cands[4] = bit(1) | bit(3);
    cands[36] = bit(2) | bit(3);

    const state = createSolverState(board, cands);
    const step = findNextStep(state, { allowForcingChains: false, assumeUnique: false });

    expect(step).not.toBeNull();
    expect(step!.technique).toBe('xy-wing');
    expect(step!.digit).toBe(3);
    expect(step!.eliminations.some((e) => e.cell === 40 && e.digit === 3)).toBe(true);
  });
});
