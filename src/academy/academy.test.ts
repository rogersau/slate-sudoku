import { describe, expect, it } from 'vitest';
import { DRILL_BANK } from './drillBank';
import { ACADEMY_LESSONS } from './lessons';
import {
  applyIsomorphismToSnapshot,
  createSolverState,
  findNextStep,
  mulberry32,
  parsePuzzleString,
} from '../engine';

describe('Technique Academy curriculum & verified drill bank', () => {
  it('provides at least 3 verified snapshots for all 20 lessons', () => {
    expect(ACADEMY_LESSONS.length).toBe(20);
    for (const lesson of ACADEMY_LESSONS) {
      const snaps = DRILL_BANK[lesson.id];
      expect(snaps, `Missing drills for ${lesson.id}`).toBeDefined();
      expect(snaps!.length, `Expected >= 3 drills for ${lesson.id}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('triggers the exact taught technique with sound eliminations/placements and visual proofs', () => {
    for (const lesson of ACADEMY_LESSONS) {
      const snaps = DRILL_BANK[lesson.id]!;
      for (const snap of snaps) {
        const board = parsePuzzleString(snap.board)!;
        const cands = Uint16Array.from(snap.cands);
        const state = createSolverState(board, cands);
        const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });

        expect(step, `No step found for ${lesson.id}`).not.toBeNull();
        expect(step!.technique).toBe(lesson.id);
        expect(step!.visual?.walkthrough?.length).toBeGreaterThanOrEqual(2);
        expect(step!.visual?.candidateHighlights?.length).toBeGreaterThan(0);

        // Verify soundness against solution
        for (const p of step!.placements) {
          expect(Number(snap.solution[p.cell])).toBe(p.digit);
        }
        for (const e of step!.eliminations) {
          expect(Number(snap.solution[e.cell])).not.toBe(e.digit);
        }
      }
    }
  });

  it('preserves exact technique and soundness under random snapshot isomorphism (infinite drills)', () => {
    const rng = mulberry32(1337);
    const sampleLessons = ['x-wing', 'skyscraper', 'xy-wing', 'w-wing', 'simple-coloring', 'xy-chain', 'forcing-chain'] as const;

    for (const techId of sampleLessons) {
      const snap = DRILL_BANK[techId]![0]!;
      for (let k = 0; k < 3; k++) {
        const iso = applyIsomorphismToSnapshot(snap.board, snap.cands, snap.solution, rng);
        const board = parsePuzzleString(iso.board)!;
        const state = createSolverState(board, Uint16Array.from(iso.cands));
        const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });

        expect(step).not.toBeNull();
        expect(step!.technique).toBe(techId);
        for (const p of step!.placements) {
          expect(Number(iso.solution[p.cell])).toBe(p.digit);
        }
        for (const e of step!.eliminations) {
          expect(Number(iso.solution[e.cell])).not.toBe(e.digit);
        }
      }
    }
  });
});
