import fs from 'node:fs';
import path from 'node:path';
import { formatPuzzleString } from '../src/engine/fastSolver';
import { gradePuzzle } from '../src/engine/humanSolver';
import { digMinimalPuzzle, isEasyOnly } from '../src/engine/generator';
import { mulberry32 } from '../src/engine/isomorphism';

const rng = mulberry32(20261227);
const buckets: { medium: Array<{ puzzle: string; solution: string }>; hard: Array<{ puzzle: string; solution: string }> } = {
  medium: [],
  hard: [],
};
const seen = new Set<string>();

let tries = 0;
while ((buckets.medium.length < 16 || buckets.hard.length < 16) && tries < 3000) {
  tries++;
  const targetClues = buckets.hard.length < 16 ? 20 + Math.floor(rng() * 5) : 26 + Math.floor(rng() * 6);
  const { puzzle, solution } = digMinimalPuzzle(rng, { targetClues, symmetric: false });
  if (isEasyOnly(puzzle)) continue;
  const grade = gradePuzzle(puzzle, { allowForcingChains: false, verifyUniqueness: false });
  if (!grade.solved) continue;
  const pStr = formatPuzzleString(puzzle);
  if (seen.has(pStr)) continue;
  if (grade.tier === 'medium' && buckets.medium.length < 16) {
    seen.add(pStr);
    buckets.medium.push({ puzzle: pStr, solution: formatPuzzleString(solution) });
  } else if (grade.tier === 'hard' && buckets.hard.length < 16) {
    seen.add(pStr);
    buckets.hard.push({ puzzle: pStr, solution: formatPuzzleString(solution) });
  }
}

console.log('Mined mid-tier bank:', { medium: buckets.medium.length, hard: buckets.hard.length, tries });
const outPath = path.resolve('src/engine/midTierBank.ts');
fs.writeFileSync(
  outPath,
  `export interface SimpleBankEntry {\n  puzzle: string;\n  solution: string;\n}\n\nexport const MID_TIER_BANK: Record<'medium' | 'hard', SimpleBankEntry[]> = ${JSON.stringify(buckets, null, 2)};\n`,
  'utf8'
);
