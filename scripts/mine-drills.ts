import fs from 'node:fs';
import path from 'node:path';
import {
  countSolutions,
  formatPuzzleString,
  parsePuzzleString,
} from '../src/engine/fastSolver';
import {
  applyStep,
  createSolverState,
  findNextStep,
  isSolvedBoard,
} from '../src/engine/humanSolver';
import { digMinimalPuzzle } from '../src/engine/generator';
import { mulberry32 } from '../src/engine/isomorphism';
import { VERIFIED_PUZZLE_BANK } from '../src/engine/puzzleBank';
import type { TechniqueId } from '../src/engine/types';

export interface MinedDrillSnapshot {
  technique: TechniqueId;
  board: string;
  cands: number[];
  solution: string;
  sourcePuzzle: string;
}

const TARGET_TECHNIQUES: TechniqueId[] = [
  'pointing',
  'claiming',
  'naked-pair',
  'hidden-pair',
  'naked-triple',
  'hidden-triple',
  'x-wing',
  'skyscraper',
  'two-string-kite',
  'empty-rectangle',
  'xy-wing',
  'xyz-wing',
  'w-wing',
  'swordfish',
  'unique-rectangle',
  'simple-coloring',
  'x-chain',
  'xy-chain',
  'medusa-3d',
  'forcing-chain',
];

const TARGET_PER_TECH = 3;
const drills: Record<string, MinedDrillSnapshot[]> = {};
for (const t of TARGET_TECHNIQUES) drills[t] = [];

const seenBoards = new Set<string>();
const rng = mulberry32(20261226);

function allFull(): boolean {
  return TARGET_TECHNIQUES.every((t) => drills[t]!.length >= TARGET_PER_TECH);
}

function neededSet(): Set<TechniqueId> {
  return new Set(TARGET_TECHNIQUES.filter((t) => drills[t]!.length < TARGET_PER_TECH));
}

function harvestFromPuzzle(puzzleStr: string, solutionStr: string, maxPicksPerPuzzle = 2): void {
  const board = parsePuzzleString(puzzleStr);
  if (!board) return;
  const state = createSolverState(board);
  const pickedThisPuzzle = new Set<TechniqueId>();
  let steps = 0;

  while (!isSolvedBoard(state.board) && steps < 350) {
    const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });
    if (!step) break;

    const needed = neededSet();
    if (
      needed.has(step.technique) &&
      !pickedThisPuzzle.has(step.technique) &&
      pickedThisPuzzle.size < maxPicksPerPuzzle &&
      (step.eliminations.length > 0 || step.placements.length > 0)
    ) {
      // Prefer clean snapshots that aren't overcrowded (e.g., >= 26 filled cells so board feels readable)
      let filled = 0;
      for (let i = 0; i < 81; i++) if (state.board[i] !== 0) filled++;
      const snapBoard = formatPuzzleString(state.board);
      if (filled >= 24 && !seenBoards.has(`${step.technique}:${snapBoard}`)) {
        seenBoards.add(`${step.technique}:${snapBoard}`);
        drills[step.technique]!.push({
          technique: step.technique,
          board: snapBoard,
          cands: Array.from(state.cands),
          solution: solutionStr,
          sourcePuzzle: puzzleStr,
        });
        pickedThisPuzzle.add(step.technique);
      }
    }

    applyStep(state, step);
    steps++;
  }
}

console.log('Phase 1: Harvesting drill snapshots from verified puzzle bank...');
for (const tier of ['expert', 'extreme', 'diabolical', 'inhuman'] as const) {
  for (const entry of VERIFIED_PUZZLE_BANK[tier]) {
    if (allFull()) break;
    harvestFromPuzzle(entry.puzzle, entry.solution, 3);
  }
}

function logStatus(label: string) {
  const missing = TARGET_TECHNIQUES.filter((t) => drills[t]!.length < TARGET_PER_TECH)
    .map((t) => `${t}:${drills[t]!.length}/${TARGET_PER_TECH}`);
  console.log(`${label} | missing(${missing.length}): ${missing.join(', ') || 'NONE!'}`);
}

logStatus('After bank');

function mutateMinimal(basePuzzle: Uint8Array, solution: Uint8Array): Uint8Array {
  const p = new Uint8Array(basePuzzle);
  const empties: number[] = [];
  const filled: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (p[i] === 0) empties.push(i);
    else filled.push(i);
  }
  const restoreCount = Math.min(empties.length, 2);
  const restored = new Set<number>();
  for (let k = 0; k < restoreCount; k++) {
    const idx = Math.floor(rng() * empties.length);
    const cell = empties.splice(idx, 1)[0]!;
    p[cell] = solution[cell]!;
    restored.add(cell);
  }
  for (let i = filled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = filled[i]!;
    filled[i] = filled[j]!;
    filled[j] = tmp;
  }
  for (const cell of [...filled, ...restored]) {
    const saved = p[cell]!;
    if (saved === 0) continue;
    p[cell] = 0;
    if (countSolutions(p, 2) !== 1) p[cell] = saved;
  }
  return p;
}

const start = Date.now();
let count = 0;
while (!allFull() && Date.now() - start < 45_000) {
  count++;
  const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues: 17, symmetric: false });
  const pStr = formatPuzzleString(puzzle);
  const sStr = formatPuzzleString(solution);
  harvestFromPuzzle(pStr, sStr, 2);

  // Also mutate a couple steps to hit rarer fish/wing patterns quickly
  let cur = puzzle;
  for (let m = 0; m < 6 && !allFull(); m++) {
    cur = mutateMinimal(cur, solution);
    harvestFromPuzzle(formatPuzzleString(cur), sStr, 2);
  }

  if (count % 30 === 0) {
    logStatus(`[${((Date.now() - start) / 1000).toFixed(1)}s, grids=${count}]`);
  }
}

logStatus(`Finished in ${((Date.now() - start) / 1000).toFixed(1)}s`);

const outPath = path.resolve('src/academy/drillBank.ts');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const outContent = `import type { TechniqueId } from '../engine/types';

export interface DrillSnapshot {
  technique: TechniqueId;
  board: string;
  cands: number[];
  solution: string;
  sourcePuzzle: string;
}

// Verified mid-solve real-game snapshots mined & validated against humanSolver.ts.
// Each snapshot is randomly isomorphized per drill session (>1.2T visual variants).
export const DRILL_BANK: Partial<Record<TechniqueId, DrillSnapshot[]>> = ${JSON.stringify(drills, null, 2)};
`;

fs.writeFileSync(outPath, outContent, 'utf8');
console.log(`Wrote drill bank to ${outPath}`);
