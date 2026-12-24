import fs from 'node:fs';
import path from 'node:path';
import {
  countSolutions,
  formatPuzzleString,
  generateCompleteGrid,
  parsePuzzleString,
  solveBoard,
} from '../src/engine/fastSolver';
import {
  applyStep,
  createSolverState,
  findNextStep,
  gradePuzzle,
  isSolvedBoard,
} from '../src/engine/humanSolver';
import { digMinimalPuzzle } from '../src/engine/generator';
import { mulberry32 } from '../src/engine/isomorphism';
import { bit } from '../src/engine/peers';
import type { DifficultyTier } from '../src/engine/types';

type HardTier = Extract<DifficultyTier, 'expert' | 'extreme' | 'diabolical' | 'inhuman'>;

interface MinedEntry {
  puzzle: string;
  solution: string;
  tier: HardTier;
  hardestTechnique: string;
  seEstimate: number;
}

const TARGETS: Record<HardTier, number> = {
  expert: 24,
  extreme: 30,
  diabolical: 28,
  inhuman: 20,
};

const buckets: Record<HardTier, MinedEntry[]> = {
  expert: [],
  extreme: [],
  diabolical: [],
  inhuman: [],
};

const seenPuzzles = new Set<string>();
const rng = mulberry32(20261225);

function allFull(): boolean {
  return (Object.keys(TARGETS) as HardTier[]).every((t) => buckets[t].length >= TARGETS[t]);
}

function needTier(t: DifficultyTier): t is HardTier {
  if (t !== 'expert' && t !== 'extreme' && t !== 'diabolical' && t !== 'inhuman') return false;
  return buckets[t].length < TARGETS[t];
}

/**
 * Verifies every human-solver step against the known solution to guarantee zero unsound steps.
 */
function verifySoundness(puzzle: Uint8Array, solution: Uint8Array): boolean {
  const state = createSolverState(puzzle);
  let steps = 0;
  while (!isSolvedBoard(state.board) && steps < 400) {
    const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });
    if (!step) break;
    for (const p of step.placements) {
      if (solution[p.cell] !== p.digit) {
        console.error(`UNSOUND PLACEMENT in ${step.name}: cell ${p.cell} placed ${p.digit}, true ${solution[p.cell]}`);
        return false;
      }
    }
    for (const e of step.eliminations) {
      if (solution[e.cell] === e.digit) {
        console.error(`UNSOUND ELIMINATION in ${step.name}: cell ${e.cell} eliminated true digit ${e.digit}`);
        return false;
      }
    }
    applyStep(state, step);
    steps++;
  }
  return true;
}

/**
 * Fast pre-filter: returns true if puzzle stalls past Hard (requires >= Expert).
 */
function passesHardFilter(board: Uint8Array): boolean {
  const state = createSolverState(board);
  while (!isSolvedBoard(state.board)) {
    const step = findNextStep(state, { allowForcingChains: false, assumeUnique: false });
    if (!step) return true; // stalled before forcing chains -> definitely >= Expert
    if (step.score >= 140) return true; // hit Expert+ technique!
    applyStep(state, step);
  }
  return false;
}

function mutateMinimal(
  basePuzzle: Uint8Array,
  solution: Uint8Array
): Uint8Array {
  const p = new Uint8Array(basePuzzle);
  // Restore 2 random empty cells from solution
  const empties: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (p[i] === 0) empties.push(i);
    else filled.push(i);
  }
  const restoreCount = Math.min(empties.length, 2 + Math.floor(rng() * 2));
  const restored = new Set<number>();
  for (let k = 0; k < restoreCount; k++) {
    const idx = Math.floor(rng() * empties.length);
    const cell = empties.splice(idx, 1)[0]!;
    p[cell] = solution[cell]!;
    restored.add(cell);
  }

  // Try removing previously-filled clues first in random order to explore new minimal neighborhoods
  for (let i = filled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = filled[i]!;
    filled[i] = filled[j]!;
    filled[j] = tmp;
  }
  const digOrder = [...filled, ...restored];
  for (const cell of digOrder) {
    const saved = p[cell]!;
    if (saved === 0) continue;
    p[cell] = 0;
    if (countSolutions(p, 2) !== 1) {
      p[cell] = saved;
    }
  }
  return p;
}

function tryRecord(puzzle: Uint8Array, solution: Uint8Array): DifficultyTier | null {
  const pStr = formatPuzzleString(puzzle);
  if (seenPuzzles.has(pStr)) return null;
  if (!passesHardFilter(puzzle)) return null;

  const grade = gradePuzzle(puzzle, { allowForcingChains: true, verifyUniqueness: false });
  if (!grade.unique) return null;

  if (needTier(grade.tier)) {
    if (!verifySoundness(puzzle, solution)) {
      throw new Error(`Soundness check failed for ${pStr}`);
    }
    seenPuzzles.add(pStr);
    buckets[grade.tier].push({
      puzzle: pStr,
      solution: formatPuzzleString(solution),
      tier: grade.tier,
      hardestTechnique: grade.hardestTechniqueName,
      seEstimate: grade.seEstimate,
    });
    return grade.tier;
  }
  return grade.tier;
}

// Well-known public-domain mathematical benchmark puzzles (verified through our solver)
// to seed the hardest Inhuman / Nightmare tier alongside freshly mined puzzles!
const CLASSIC_PUBLIC_SEEDS = [
  // Arto Inkala 2012 (famous SE 10.7 benchmark)
  '800000000003600000070090200050007000000045700000100030001000068008500010090000400',
  // AI Escargot (Arto Inkala 2006)
  '100007090030020008009600500005300900010080002600004000300000010040000007007000300',
  // Platinum Blonde (famous hardest benchmark)
  '000000012000000003002300400001800005060070800000009000008500000900040500470006000',
  // Golden Nugget
  '000000039000001005003050800008090006070002000100400000009080050020000600400700000',
  // Easter Monster
  '100000002090400050006000700050903000000070000000850040700000600030009080002000001',
  // Tareq / Hard17 benchmark
  '000000010400000000020000000000050407008000300001090000300400200050100000000806000',
];

console.log('Checking classic public-domain benchmark seeds...');
for (const seedStr of CLASSIC_PUBLIC_SEEDS) {
  const b = parsePuzzleString(seedStr);
  if (!b) continue;
  const sol = solveBoard(b, true);
  if (!sol) continue;
  const tier = tryRecord(b, sol);
  console.log(`  Benchmark graded -> ${tier}`);
}

const startTime = Date.now();
let baseGrids = 0;
let mutations = 0;

// Keep mining until all buckets full or 90s cap
while (!allFull() && Date.now() - startTime < 90_000) {
  baseGrids++;
  const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues: 17, symmetric: false });
  const tier = tryRecord(puzzle, solution);

  // If this minimal grid already reached hard/expert/extreme/diabolical, hill-climb nearby!
  if (tier === 'expert' || tier === 'extreme' || tier === 'diabolical' || tier === 'inhuman') {
    let current = puzzle;
    let recordedFromThisGrid = 0;
    const maxMutations = buckets.inhuman.length < TARGETS.inhuman || buckets.diabolical.length < TARGETS.diabolical ? 40 : 15;
    for (let m = 0; m < maxMutations && recordedFromThisGrid < 2 && !allFull(); m++) {
      mutations++;
      const next = mutateMinimal(current, solution);
      const nextTier = tryRecord(next, solution);
      if (nextTier === 'diabolical' || nextTier === 'inhuman' || nextTier === 'extreme') {
        current = next;
        recordedFromThisGrid++;
      }
    }
  } else if (baseGrids % 5 === 0 && (buckets.diabolical.length < TARGETS.diabolical || buckets.inhuman.length < TARGETS.inhuman)) {
    // Occasional short walk on fresh minimal grid too
    const next = mutateMinimal(puzzle, solution);
    mutations++;
    tryRecord(next, solution);
  }

  if (baseGrids % 25 === 0) {
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(
      `[${elapsed}s] grids=${baseGrids} muts=${mutations} | ` +
        `expert=${buckets.expert.length}/${TARGETS.expert} ` +
        `extreme=${buckets.extreme.length}/${TARGETS.extreme} ` +
        `diabolical=${buckets.diabolical.length}/${TARGETS.diabolical} ` +
        `inhuman=${buckets.inhuman.length}/${TARGETS.inhuman}`
    );
  }
}

console.log('Final mined counts:', {
  expert: buckets.expert.length,
  extreme: buckets.extreme.length,
  diabolical: buckets.diabolical.length,
  inhuman: buckets.inhuman.length,
  elapsedSec: ((Date.now() - startTime) / 1000).toFixed(1),
});

// Emit clean TypeScript puzzleBank.ts
const outPath = path.resolve('src/engine/puzzleBank.ts');
const content = `import type { DifficultyTier } from './types';

export interface BankEntry {
  puzzle: string;
  solution: string;
  tier: DifficultyTier;
  hardestTechnique: string;
  seEstimate: number;
}

// Verified unique & human-logic graded puzzles across upper tiers.
// Each entry expands via symmetry-preserving isomorphism into >1.2 trillion distinct boards.
export const VERIFIED_PUZZLE_BANK: Record<
  Extract<DifficultyTier, 'expert' | 'extreme' | 'diabolical' | 'inhuman'>,
  BankEntry[]
> = ${JSON.stringify(buckets, null, 2)};
`;

fs.writeFileSync(outPath, content, 'utf8');
console.log(`Wrote verified puzzle bank to ${outPath}`);
