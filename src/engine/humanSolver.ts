import {
  ALL_UNITS,
  BOXES,
  BOX_OF,
  COLS,
  COL_OF,
  PEERS,
  ROWS,
  ROW_OF,
  bit,
  cellLabel,
  lowestDigit,
  maskToDigits,
  popcount,
  sees,
} from './peers';
import { computeCandidates, countSolutions } from './fastSolver';
import type {
  CandidateHighlight,
  CellDigit,
  DifficultyTier,
  GradeResult,
  SolveStep,
  TechniqueId,
  VisualLink,
} from './types';

export interface SolverBoardState {
  board: Uint8Array;
  cands: Uint16Array;
}

export function createSolverState(
  board: Uint8Array,
  initialCands?: Uint16Array
): SolverBoardState {
  const b = new Uint8Array(board);
  const c = initialCands ? new Uint16Array(initialCands) : computeCandidates(b);
  return { board: b, cands: c };
}

export function applyStep(state: SolverBoardState, step: SolveStep): void {
  for (const { cell, digit } of step.placements) {
    state.board[cell] = digit;
    state.cands[cell] = 0;
    const mask = bit(digit);
    const peers = PEERS[cell]!;
    for (let i = 0; i < peers.length; i++) {
      state.cands[peers[i]!]! &= ~mask;
    }
  }
  for (const { cell, digit } of step.eliminations) {
    state.cands[cell]! &= ~bit(digit);
  }
}

function dedupeElims(elims: CellDigit[]): CellDigit[] {
  const seen = new Set<number>();
  const out: CellDigit[] = [];
  for (const e of elims) {
    const key = e.cell * 10 + e.digit;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(e);
    }
  }
  return out;
}

function formatCellList(cells: number[], max = 4): string {
  const labels = cells.slice(0, max).map(cellLabel);
  if (cells.length > max) labels.push(`+${cells.length - max} more`);
  return labels.join(', ');
}

// ============================================================================
// TIER 1: SINGLES (Easy)
// ============================================================================

function findFullHouse(state: SolverBoardState): SolveStep | null {
  for (const unit of ALL_UNITS) {
    let emptyCell = -1;
    let emptyCount = 0;
    for (const c of unit.cells) {
      if (state.board[c] === 0) {
        emptyCell = c;
        emptyCount++;
        if (emptyCount > 1) break;
      }
    }
    if (emptyCount === 1 && emptyCell !== -1) {
      const mask = state.cands[emptyCell]!;
      if (popcount(mask) === 1) {
        const d = lowestDigit(mask);
        return {
          technique: 'full-house',
          name: 'Last Open Cell',
          tier: 'easy',
          score: 4,
          nudge: `Check ${unit.label} — only one square is still empty.`,
          description: `${cellLabel(emptyCell)} is the last empty square in ${unit.label}, so it must be ${d}.`,
          focusCells: [emptyCell],
          secondaryCells: [],
          digit: d,
          placements: [{ cell: emptyCell, digit: d }],
          eliminations: [],
          visual: {
            evidenceCells: [],
            resultCells: [emptyCell],
            unitHighlights: [{ kind: unit.kind, index: unit.unitNumber, role: 'base' }],
            candidateHighlights: [{ cell: emptyCell, digit: d, role: 'place' }],
            walkthrough: [
              { label: '1. Spot the full house', text: `${unit.label} already has 8 of its 9 numbers filled.` },
              { label: '2. Why it works', text: `Every row, column, and box needs 1–9 once, so only ${d} is missing.` },
              { label: '3. Place the number', text: `Put ${d} in ${cellLabel(emptyCell)}.` },
            ],
          },
        };
      }
    }
  }
  return null;
}

function findHiddenSingle(state: SolverBoardState): SolveStep | null {
  const unitOrder = [
    ...ALL_UNITS.filter((u) => u.kind === 'box'),
    ...ALL_UNITS.filter((u) => u.kind === 'row'),
    ...ALL_UNITS.filter((u) => u.kind === 'col'),
  ];

  for (const unit of unitOrder) {
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      let target = -1;
      let count = 0;
      for (const c of unit.cells) {
        if ((state.cands[c]! & m) !== 0) {
          target = c;
          count++;
          if (count > 1) break;
        }
      }
      if (count === 1 && target !== -1) {
        return {
          technique: 'hidden-single',
          name: 'Hidden Single',
          tier: 'easy',
          score: unit.kind === 'box' ? 12 : 14,
          nudge: `Look for ${d} inside ${unit.label} — only one square can take it.`,
          description: `${d} has only one legal spot in ${unit.label}: ${cellLabel(target)}.`,
          focusCells: [target],
          secondaryCells: [],
          digit: d,
          placements: [{ cell: target, digit: d }],
          eliminations: [],
          visual: {
            evidenceCells: [],
            resultCells: [target],
            unitHighlights: [{ kind: unit.kind, index: unit.unitNumber, role: 'base' }],
            candidateHighlights: [{ cell: target, digit: d, role: 'place' }],
            walkthrough: [
              { label: '1. Scan the house', text: `Look at every open square in ${unit.label} for ${d}.` },
              { label: '2. Only one home', text: `Every other open square in ${unit.label} is blocked from being ${d}.` },
              { label: '3. Place the number', text: `Put ${d} in ${cellLabel(target)}.` },
            ],
          },
        };
      }
    }
  }
  return null;
}

function findNakedSingle(state: SolverBoardState): SolveStep | null {
  for (let i = 0; i < 81; i++) {
    if (state.board[i] === 0 && popcount(state.cands[i]!) === 1) {
      const d = lowestDigit(state.cands[i]!);
      return {
        technique: 'naked-single',
        name: 'Naked Single',
        tier: 'easy',
        score: 10,
        nudge: `Check ${cellLabel(i)} — eight other numbers already reach it.`,
        description: `${cellLabel(i)} has only one possible number left: ${d}.`,
        focusCells: [i],
        secondaryCells: [],
        digit: d,
        placements: [{ cell: i, digit: d }],
        eliminations: [],
        visual: {
          evidenceCells: [i],
          resultCells: [i],
          candidateHighlights: [{ cell: i, digit: d, role: 'place' }],
          walkthrough: [
            { label: '1. Check one square', text: `Look at ${cellLabel(i)} and the numbers in its row, column, and box.` },
            { label: '2. Eight numbers ruled out', text: `Every digit except ${d} is already placed in a row, column, or box reaching ${cellLabel(i)}.` },
            { label: '3. Place the number', text: `${cellLabel(i)} must be ${d}.` },
          ],
        },
      };
    }
  }
  return null;
}

// ============================================================================
// TIER 2: LOCKED CANDIDATES & PAIRS (Medium)
// ============================================================================

function findLockedCandidatesPointing(state: SolverBoardState): SolveStep | null {
  for (let b = 0; b < 9; b++) {
    const boxCells = BOXES[b]!;
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const positions: number[] = [];
      for (const c of boxCells) {
        if ((state.cands[c]! & m) !== 0) positions.push(c);
      }
      if (positions.length < 2 || positions.length > 3) continue;

      const firstRow = ROW_OF[positions[0]!]!;
      if (positions.every((c) => ROW_OF[c] === firstRow)) {
        const elims: CellDigit[] = [];
        for (const c of ROWS[firstRow]!) {
          if (BOX_OF[c] !== b && (state.cands[c]! & m) !== 0) {
            elims.push({ cell: c, digit: d });
          }
        }
        if (elims.length > 0) {
          const linkKind = positions.length === 2 ? ('strong' as const) : ('group' as const);
          const links: VisualLink[] = [
            { fromCell: positions[0]!, toCell: positions[positions.length - 1]!, kind: linkKind, digit: d },
          ];
          return {
            technique: 'pointing',
            name: 'Pointing Line',
            tier: 'medium',
            score: 50,
            nudge: `Look at ${d} inside Box ${b + 1} — every spot sits on the same row.`,
            description: `In Box ${b + 1}, ${d} can only go in Row ${firstRow + 1} (${formatCellList(positions)}), so remove ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: positions,
            secondaryCells: [],
            digit: d,
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: positions,
              resultCells: elims.map((e) => e.cell),
              unitHighlights: [
                { kind: 'box', index: b, role: 'base' },
                { kind: 'row', index: firstRow, role: 'cover' },
              ],
              links,
              candidateHighlights: [
                ...positions.map((cell) => ({ cell, digit: d, role: 'primary' as const })),
                ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Spot the line', text: `Inside Box ${b + 1}, ${d} can only go in ${formatCellList(positions)} — all on Row ${firstRow + 1}.` },
                { label: '2. Why it works', text: `Box ${b + 1} must put its ${d} somewhere on Row ${firstRow + 1}, so Row ${firstRow + 1} can't put ${d} anywhere outside Box ${b + 1}.` },
                { label: '3. Remove extras', text: `Remove ${d} from the rest of Row ${firstRow + 1}: ${formatCellList(elims.map((e) => e.cell))}.` },
              ],
            },
          };
        }
      }

      const firstCol = COL_OF[positions[0]!]!;
      if (positions.every((c) => COL_OF[c] === firstCol)) {
        const elims: CellDigit[] = [];
        for (const c of COLS[firstCol]!) {
          if (BOX_OF[c] !== b && (state.cands[c]! & m) !== 0) {
            elims.push({ cell: c, digit: d });
          }
        }
        if (elims.length > 0) {
          const linkKind = positions.length === 2 ? ('strong' as const) : ('group' as const);
          const links: VisualLink[] = [
            { fromCell: positions[0]!, toCell: positions[positions.length - 1]!, kind: linkKind, digit: d },
          ];
          return {
            technique: 'pointing',
            name: 'Pointing Line',
            tier: 'medium',
            score: 50,
            nudge: `Look at ${d} inside Box ${b + 1} — every spot sits on the same column.`,
            description: `In Box ${b + 1}, ${d} can only go in Col ${firstCol + 1} (${formatCellList(positions)}), so remove ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: positions,
            secondaryCells: [],
            digit: d,
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: positions,
              resultCells: elims.map((e) => e.cell),
              unitHighlights: [
                { kind: 'box', index: b, role: 'base' },
                { kind: 'col', index: firstCol, role: 'cover' },
              ],
              links,
              candidateHighlights: [
                ...positions.map((cell) => ({ cell, digit: d, role: 'primary' as const })),
                ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Spot the line', text: `Inside Box ${b + 1}, ${d} can only go in ${formatCellList(positions)} — all on Col ${firstCol + 1}.` },
                { label: '2. Why it works', text: `Box ${b + 1} must put its ${d} on Col ${firstCol + 1}, so no other square on Col ${firstCol + 1} can be ${d}.` },
                { label: '3. Remove extras', text: `Remove ${d} from ${formatCellList(elims.map((e) => e.cell))}.` },
              ],
            },
          };
        }
      }
    }
  }
  return null;
}

function findLockedCandidatesClaiming(state: SolverBoardState): SolveStep | null {
  const lineUnits = ALL_UNITS.filter((u) => u.kind === 'row' || u.kind === 'col');
  for (const unit of lineUnits) {
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const positions: number[] = [];
      for (const c of unit.cells) {
        if ((state.cands[c]! & m) !== 0) positions.push(c);
      }
      if (positions.length < 2 || positions.length > 3) continue;

      const box = BOX_OF[positions[0]!]!;
      if (positions.every((c) => BOX_OF[c] === box)) {
        const elims: CellDigit[] = [];
        for (const c of BOXES[box]!) {
          const inLine = unit.kind === 'row' ? ROW_OF[c] === unit.unitNumber : COL_OF[c] === unit.unitNumber;
          if (!inLine && (state.cands[c]! & m) !== 0) {
            elims.push({ cell: c, digit: d });
          }
        }
        if (elims.length > 0) {
          const linkKind = positions.length === 2 ? ('strong' as const) : ('group' as const);
          const links: VisualLink[] = [
            { fromCell: positions[0]!, toCell: positions[positions.length - 1]!, kind: linkKind, digit: d },
          ];
          return {
            technique: 'claiming',
            name: 'Claiming Line',
            tier: 'medium',
            score: 50,
            nudge: `Check ${unit.label} for ${d} — all of its spots fall inside Box ${box + 1}.`,
            description: `In ${unit.label}, ${d} only fits inside Box ${box + 1} (${formatCellList(positions)}), so remove ${d} from the rest of Box ${box + 1}: ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: positions,
            secondaryCells: [],
            digit: d,
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: positions,
              resultCells: elims.map((e) => e.cell),
              unitHighlights: [
                { kind: unit.kind, index: unit.unitNumber, role: 'base' },
                { kind: 'box', index: box, role: 'cover' },
              ],
              links,
              candidateHighlights: [
                ...positions.map((cell) => ({ cell, digit: d, role: 'primary' as const })),
                ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Spot the line', text: `In ${unit.label}, every place for ${d} (${formatCellList(positions)}) lies inside Box ${box + 1}.` },
                { label: '2. Why it works', text: `${unit.label} has to put its ${d} in one of those squares, which also fills Box ${box + 1}'s ${d}.` },
                { label: '3. Remove extras', text: `Remove ${d} from the other squares in Box ${box + 1}: ${formatCellList(elims.map((e) => e.cell))}.` },
              ],
            },
          };
        }
      }
    }
  }
  return null;
}

function findNakedSubset(state: SolverBoardState, size: 2 | 3 | 4): SolveStep | null {
  const techMap: Record<2 | 3 | 4, { id: TechniqueId; name: string; tier: DifficultyTier; score: number }> = {
    2: { id: 'naked-pair', name: 'Naked Pair', tier: 'medium', score: 60 },
    3: { id: 'naked-triple', name: 'Naked Triple', tier: 'hard', score: 85 },
    4: { id: 'naked-quad', name: 'Naked Quad', tier: 'hard', score: 120 },
  };
  const info = techMap[size];

  for (const unit of ALL_UNITS) {
    const eligible = unit.cells.filter((c) => {
      const pc = popcount(state.cands[c]!);
      return pc >= 2 && pc <= size;
    });
    if (eligible.length < size) continue;

    const chosen: number[] = [];

    const search = (startIdx: number, unionMask: number): SolveStep | null => {
      if (chosen.length === size) {
        if (popcount(unionMask) !== size) return null;
        const elims: CellDigit[] = [];
        for (const c of unit.cells) {
          if (chosen.includes(c)) continue;
          const overlap = state.cands[c]! & unionMask;
          if (overlap !== 0) {
            for (const d of maskToDigits(overlap)) {
              elims.push({ cell: c, digit: d });
            }
          }
        }
        if (elims.length > 0) {
          const digits = maskToDigits(unionMask);
          const digitsStr = digits.join(', ');
          const targetCells = [...new Set(elims.map((e) => e.cell))];
          const candHighlights: CandidateHighlight[] = [];
          for (const c of chosen) {
            for (const d of maskToDigits(state.cands[c]!)) {
              candHighlights.push({ cell: c, digit: d, role: 'primary' });
            }
          }
          for (const e of elims) {
            candHighlights.push({ cell: e.cell, digit: e.digit, role: 'eliminate' });
          }
          return {
            technique: info.id,
            name: info.name,
            tier: info.tier,
            score: info.score,
            nudge: `Look in ${unit.label} for ${size} squares that only allow the same ${size} numbers.`,
            description: `${formatCellList(chosen)} in ${unit.label} lock {${digitsStr}}, removing them from ${formatCellList(targetCells)}.`,
            focusCells: [...chosen],
            secondaryCells: [],
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: [...chosen],
              resultCells: targetCells,
              unitHighlights: [{ kind: unit.kind, index: unit.unitNumber, role: 'base' }],
              candidateHighlights: candHighlights,
              walkthrough: [
                { label: '1. Spot the group', text: `In ${unit.label}, the ${size} squares ${formatCellList(chosen)} only allow numbers from {${digitsStr}}.` },
                { label: '2. Why it works', text: `Those ${size} squares have to use all ${size} numbers {${digitsStr}} between them, leaving none for the rest of ${unit.label}.` },
                { label: '3. Remove extras', text: `Remove {${digitsStr}} from ${formatCellList(targetCells)}.` },
              ],
            },
          };
        }
        return null;
      }

      for (let i = startIdx; i <= eligible.length - (size - chosen.length); i++) {
        const cell = eligible[i]!;
        const nextUnion = unionMask | state.cands[cell]!;
        if (popcount(nextUnion) > size) continue;
        chosen.push(cell);
        const found = search(i + 1, nextUnion);
        if (found) return found;
        chosen.pop();
      }
      return null;
    };

    const res = search(0, 0);
    if (res) return res;
  }
  return null;
}

function findHiddenSubset(state: SolverBoardState, size: 2 | 3 | 4): SolveStep | null {
  const techMap: Record<2 | 3 | 4, { id: TechniqueId; name: string; tier: DifficultyTier; score: number }> = {
    2: { id: 'hidden-pair', name: 'Hidden Pair', tier: 'medium', score: 70 },
    3: { id: 'hidden-triple', name: 'Hidden Triple', tier: 'hard', score: 100 },
    4: { id: 'hidden-quad', name: 'Hidden Quad', tier: 'hard', score: 135 },
  };
  const info = techMap[size];

  for (const unit of ALL_UNITS) {
    const digitPos: Array<{ digit: number; posMask: number }> = [];
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      let posMask = 0;
      let cnt = 0;
      for (let idx = 0; idx < 9; idx++) {
        if ((state.cands[unit.cells[idx]!]! & m) !== 0) {
          posMask |= 1 << idx;
          cnt++;
        }
      }
      if (cnt >= 2 && cnt <= size) {
        digitPos.push({ digit: d, posMask });
      }
    }
    if (digitPos.length < size) continue;

    const chosenDigits: number[] = [];

    const search = (startIdx: number, unionPos: number): SolveStep | null => {
      if (chosenDigits.length === size) {
        if (popcount(unionPos) !== size) return null;
        let digitMask = 0;
        for (const d of chosenDigits) digitMask |= bit(d);

        const cells: number[] = [];
        const elims: CellDigit[] = [];
        const candHighlights: CandidateHighlight[] = [];
        for (let idx = 0; idx < 9; idx++) {
          if ((unionPos & (1 << idx)) === 0) continue;
          const cell = unit.cells[idx]!;
          cells.push(cell);
          const kept = state.cands[cell]! & digitMask;
          for (const d of maskToDigits(kept)) {
            candHighlights.push({ cell, digit: d, role: 'primary' });
          }
          const extra = state.cands[cell]! & ~digitMask;
          if (extra !== 0) {
            for (const d of maskToDigits(extra)) {
              elims.push({ cell, digit: d });
              candHighlights.push({ cell, digit: d, role: 'eliminate' });
            }
          }
        }
        if (elims.length > 0) {
          const digitsStr = chosenDigits.join(', ');
          const targetCells = [...new Set(elims.map((e) => e.cell))];
          return {
            technique: info.id,
            name: info.name,
            tier: info.tier,
            score: info.score,
            nudge: `In ${unit.label}, ${size} numbers only fit in the same ${size} squares.`,
            description: `In ${unit.label}, {${digitsStr}} can only go in ${formatCellList(cells)}, so remove all other notes from those squares.`,
            focusCells: cells,
            secondaryCells: [],
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: cells,
              resultCells: targetCells,
              unitHighlights: [{ kind: unit.kind, index: unit.unitNumber, role: 'base' }],
              candidateHighlights: candHighlights,
              walkthrough: [
                { label: '1. Spot restricted numbers', text: `In ${unit.label}, the numbers {${digitsStr}} only appear inside ${formatCellList(cells)}.` },
                { label: '2. Why it works', text: `Since those ${size} numbers have nowhere else to go in ${unit.label}, they fill those ${size} squares completely.` },
                { label: '3. Clear other notes', text: `Remove every number outside {${digitsStr}} from ${formatCellList(targetCells)}.` },
              ],
            },
          };
        }
        return null;
      }

      for (let i = startIdx; i <= digitPos.length - (size - chosenDigits.length); i++) {
        const entry = digitPos[i]!;
        const nextUnion = unionPos | entry.posMask;
        if (popcount(nextUnion) > size) continue;
        chosenDigits.push(entry.digit);
        const found = search(i + 1, nextUnion);
        if (found) return found;
        chosenDigits.pop();
      }
      return null;
    };

    const res = search(0, 0);
    if (res) return res;
  }
  return null;
}

// ============================================================================
// BASIC & ADVANCED FISH (X-Wing, Swordfish, Jellyfish)
// ============================================================================

function findBasicFish(state: SolverBoardState, size: 2 | 3 | 4): SolveStep | null {
  const techMap: Record<2 | 3 | 4, { id: TechniqueId; name: string; tier: DifficultyTier; score: number }> = {
    2: { id: 'x-wing', name: 'X-Wing', tier: 'expert', score: 145 },
    3: { id: 'swordfish', name: 'Swordfish', tier: 'extreme', score: 275 },
    4: { id: 'jellyfish', name: 'Jellyfish', tier: 'diabolical', score: 350 },
  };
  const info = techMap[size];

  for (let d = 1; d <= 9; d++) {
    const m = bit(d);

    for (const byRow of [true, false]) {
      const lines: Array<{ line: number; coverMask: number }> = [];
      for (let l = 0; l < 9; l++) {
        let coverMask = 0;
        let cnt = 0;
        for (let k = 0; k < 9; k++) {
          const cell = byRow ? l * 9 + k : k * 9 + l;
          if ((state.cands[cell]! & m) !== 0) {
            coverMask |= 1 << k;
            cnt++;
          }
        }
        if (cnt >= 2 && cnt <= size) {
          lines.push({ line: l, coverMask });
        }
      }
      if (lines.length < size) continue;

      const chosen: number[] = [];
      const search = (startIdx: number, unionCover: number): SolveStep | null => {
        if (chosen.length === size) {
          if (popcount(unionCover) !== size) return null;
          const baseSet = new Set(chosen);
          const elims: CellDigit[] = [];
          const focusCells: number[] = [];
          const coverIndices: number[] = [];

          for (let k = 0; k < 9; k++) {
            if ((unionCover & (1 << k)) === 0) continue;
            coverIndices.push(k);
            for (let l = 0; l < 9; l++) {
              const cell = byRow ? l * 9 + k : k * 9 + l;
              if ((state.cands[cell]! & m) === 0) continue;
              if (baseSet.has(l)) {
                focusCells.push(cell);
              } else {
                elims.push({ cell, digit: d });
              }
            }
          }

          if (elims.length > 0) {
            const baseLabel = byRow ? 'rows' : 'columns';
            const coverLabel = byRow ? 'columns' : 'rows';
            const baseKind = byRow ? ('row' as const) : ('col' as const);
            const coverKind = byRow ? ('col' as const) : ('row' as const);
            const baseNums = chosen.map((x) => x + 1).join(' and ');
            const coverNums = coverIndices.map((x) => x + 1).join(' and ');

            const links: VisualLink[] = [];
            for (const bLine of chosen) {
              const lineCells = focusCells.filter((c) => (byRow ? ROW_OF[c] === bLine : COL_OF[c] === bLine));
              for (let i = 0; i < lineCells.length - 1; i++) {
                links.push({ fromCell: lineCells[i]!, toCell: lineCells[i + 1]!, kind: 'fish', digit: d });
              }
            }
            if (size === 2) {
              for (const cLine of coverIndices) {
                const lineCells = focusCells.filter((c) => (byRow ? COL_OF[c] === cLine : ROW_OF[c] === cLine));
                if (lineCells.length === 2) {
                  links.push({ fromCell: lineCells[0]!, toCell: lineCells[1]!, kind: 'weak', digit: d });
                }
              }
            }

            return {
              technique: info.id,
              name: info.name,
              tier: info.tier,
              score: info.score,
              nudge: `Look at ${d} in ${baseLabel} ${baseNums} — they line up on the same ${size} ${coverLabel}.`,
              description: `${info.name} on ${d} in ${baseLabel} ${baseNums} locks ${coverLabel} ${coverNums}, removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells,
              secondaryCells: [],
              digit: d,
              placements: [],
              eliminations: elims,
              visual: {
                evidenceCells: focusCells,
                resultCells: elims.map((e) => e.cell),
                unitHighlights: [
                  ...chosen.map((idx) => ({ kind: baseKind, index: idx, role: 'base' as const })),
                  ...coverIndices.map((idx) => ({ kind: coverKind, index: idx, role: 'cover' as const })),
                ],
                links,
                candidateHighlights: [
                  ...focusCells.map((cell) => ({ cell, digit: d, role: 'primary' as const })),
                  ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
                ],
                walkthrough: [
                  { label: '1. Spot the alignment', text: `Look at ${baseLabel} ${baseNums}. In each of them, ${d} can only go in ${coverLabel} ${coverNums}.` },
                  { label: '2. Why it works', text: `Each of those ${size} ${baseLabel} needs a ${d}, so together they use up all ${size} spots in ${coverLabel} ${coverNums}.` },
                  { label: '3. Remove extras', text: `The other ${d}s in ${coverLabel} ${coverNums} can go: ${formatCellList(elims.map((e) => e.cell))}.` },
                ],
              },
            };
          }
          return null;
        }

        for (let i = startIdx; i <= lines.length - (size - chosen.length); i++) {
          const entry = lines[i]!;
          const nextUnion = unionCover | entry.coverMask;
          if (popcount(nextUnion) > size) continue;
          chosen.push(entry.line);
          const found = search(i + 1, nextUnion);
          if (found) return found;
          chosen.pop();
        }
        return null;
      };

      const res = search(0, 0);
      if (res) return res;
    }
  }
  return null;
}

// ============================================================================
// TIER 4: SINGLE-DIGIT WINGS (Expert)
// ============================================================================

function findSkyscraper(state: SolverBoardState): SolveStep | null {
  for (let d = 1; d <= 9; d++) {
    const m = bit(d);

    for (const byRow of [true, false]) {
      const pairs: Array<{ line: number; a: number; b: number; posA: number; posB: number }> = [];
      for (let l = 0; l < 9; l++) {
        const cells: number[] = [];
        const poses: number[] = [];
        for (let k = 0; k < 9; k++) {
          const cell = byRow ? l * 9 + k : k * 9 + l;
          if ((state.cands[cell]! & m) !== 0) {
            cells.push(cell);
            poses.push(k);
          }
        }
        if (cells.length === 2) {
          pairs.push({ line: l, a: cells[0]!, b: cells[1]!, posA: poses[0]!, posB: poses[1]! });
        }
      }

      for (let i = 0; i < pairs.length; i++) {
        for (let j = i + 1; j < pairs.length; j++) {
          const p1 = pairs[i]!;
          const p2 = pairs[j]!;

          let base1 = -1;
          let base2 = -1;
          let roof1 = -1;
          let roof2 = -1;
          if (p1.posA === p2.posA && p1.posB !== p2.posB) {
            base1 = p1.a;
            base2 = p2.a;
            roof1 = p1.b;
            roof2 = p2.b;
          } else if (p1.posA === p2.posB && p1.posB !== p2.posA) {
            base1 = p1.a;
            base2 = p2.b;
            roof1 = p1.b;
            roof2 = p2.a;
          } else if (p1.posB === p2.posA && p1.posA !== p2.posB) {
            base1 = p1.b;
            base2 = p2.a;
            roof1 = p1.a;
            roof2 = p2.b;
          } else if (p1.posB === p2.posB && p1.posA !== p2.posA) {
            base1 = p1.b;
            base2 = p2.b;
            roof1 = p1.a;
            roof2 = p2.a;
          } else {
            continue;
          }

          const elims: CellDigit[] = [];
          for (let c = 0; c < 81; c++) {
            if (c === base1 || c === base2 || c === roof1 || c === roof2) continue;
            if ((state.cands[c]! & m) !== 0 && sees(c, roof1) && sees(c, roof2)) {
              elims.push({ cell: c, digit: d });
            }
          }
          if (elims.length > 0) {
            const lineWord = byRow ? 'rows' : 'columns';
            const alignWord = byRow ? `Col ${COL_OF[base1]! + 1}` : `Row ${ROW_OF[base1]! + 1}`;
            return {
              technique: 'skyscraper',
              name: 'Skyscraper',
              tier: 'expert',
              score: 160,
              nudge: `Look at ${d} — two ${lineWord} each have only 2 spots left, lined up on ${alignWord}.`,
              description: `Skyscraper on ${d}: at least one roof (${cellLabel(roof1)} or ${cellLabel(roof2)}) must be ${d}, removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells: [roof1, roof2],
              secondaryCells: [base1, base2],
              digit: d,
              placements: [],
              eliminations: elims,
              visual: {
                evidenceCells: [roof1, roof2],
                supportCells: [base1, base2],
                resultCells: elims.map((e) => e.cell),
                links: [
                  { fromCell: roof1, toCell: base1, kind: 'strong', digit: d },
                  { fromCell: base1, toCell: base2, kind: 'weak', digit: d },
                  { fromCell: base2, toCell: roof2, kind: 'strong', digit: d },
                ],
                candidateHighlights: [
                  { cell: roof1, digit: d, role: 'primary' },
                  { cell: roof2, digit: d, role: 'primary' },
                  { cell: base1, digit: d, role: 'secondary' },
                  { cell: base2, digit: d, role: 'secondary' },
                  ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
                ],
                walkthrough: [
                  { label: '1. Spot two pairs', text: `Two ${lineWord} each have only 2 places for ${d}, and one end of each lines up on ${alignWord} (${cellLabel(base1)} and ${cellLabel(base2)}).` },
                  { label: '2. Why it works', text: `${cellLabel(base1)} and ${cellLabel(base2)} share ${alignWord}, so they can't both be ${d}. That means at least one of the other ends — ${cellLabel(roof1)} or ${cellLabel(roof2)} — must be ${d}.` },
                  { label: '3. Remove extras', text: `Any square sharing a row, column, or box with both ${cellLabel(roof1)} and ${cellLabel(roof2)} can't be ${d}: remove ${d} from ${formatCellList(elims.map((e) => e.cell))}.` },
                ],
              },
            };
          }
        }
      }
    }
  }
  return null;
}

function findTwoStringKite(state: SolverBoardState): SolveStep | null {
  for (let d = 1; d <= 9; d++) {
    const m = bit(d);
    const rowPairs: Array<[number, number]> = [];
    const colPairs: Array<[number, number]> = [];

    for (let r = 0; r < 9; r++) {
      const cells = ROWS[r]!.filter((c) => (state.cands[c]! & m) !== 0);
      if (cells.length === 2) rowPairs.push([cells[0]!, cells[1]!]);
    }
    for (let c = 0; c < 9; c++) {
      const cells = COLS[c]!.filter((cell) => (state.cands[cell]! & m) !== 0);
      if (cells.length === 2) colPairs.push([cells[0]!, cells[1]!]);
    }

    for (const [rA, rB] of rowPairs) {
      for (const [cA, cB] of colPairs) {
        if (rA === cA || rA === cB || rB === cA || rB === cB) continue;

        const combos: Array<[number, number, number, number]> = [
          [rA, cA, rB, cB],
          [rA, cB, rB, cA],
          [rB, cA, rA, cB],
          [rB, cB, rA, cA],
        ];
        for (const [inBoxR, inBoxC, freeR, freeC] of combos) {
          if (BOX_OF[inBoxR] !== BOX_OF[inBoxC]) continue;
          const elims: CellDigit[] = [];
          for (let cell = 0; cell < 81; cell++) {
            if (cell === inBoxR || cell === inBoxC || cell === freeR || cell === freeC) continue;
            if ((state.cands[cell]! & m) !== 0 && sees(cell, freeR) && sees(cell, freeC)) {
              elims.push({ cell, digit: d });
            }
          }
          if (elims.length > 0) {
            const boxIdx = BOX_OF[inBoxR]!;
            return {
              technique: 'two-string-kite',
              name: '2-String Kite',
              tier: 'expert',
              score: 170,
              nudge: `Look at ${d} — a 2-spot row and a 2-spot column meet inside Box ${boxIdx + 1}.`,
              description: `2-String Kite on ${d}: at least one outer end (${cellLabel(freeR)} or ${cellLabel(freeC)}) must be ${d}, removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells: [freeR, freeC],
              secondaryCells: [inBoxR, inBoxC],
              digit: d,
              placements: [],
              eliminations: elims,
              visual: {
                evidenceCells: [freeR, freeC],
                supportCells: [inBoxR, inBoxC],
                resultCells: elims.map((e) => e.cell),
                unitHighlights: [{ kind: 'box', index: boxIdx, role: 'base' }],
                links: [
                  { fromCell: freeR, toCell: inBoxR, kind: 'strong', digit: d },
                  { fromCell: inBoxR, toCell: inBoxC, kind: 'weak', digit: d },
                  { fromCell: inBoxC, toCell: freeC, kind: 'strong', digit: d },
                ],
                candidateHighlights: [
                  { cell: freeR, digit: d, role: 'primary' },
                  { cell: freeC, digit: d, role: 'primary' },
                  { cell: inBoxR, digit: d, role: 'secondary' },
                  { cell: inBoxC, digit: d, role: 'secondary' },
                  ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
                ],
                walkthrough: [
                  { label: '1. Spot the two strings', text: `Row ${ROW_OF[freeR]! + 1} and Col ${COL_OF[freeC]! + 1} each have only 2 spots for ${d}, with one end of each sitting inside Box ${boxIdx + 1}.` },
                  { label: '2. Why it works', text: `${cellLabel(inBoxR)} and ${cellLabel(inBoxC)} share Box ${boxIdx + 1}, so they can't both be ${d}. Therefore at least one outer end (${cellLabel(freeR)} or ${cellLabel(freeC)}) must be ${d}.` },
                  { label: '3. Remove extras', text: `Remove ${d} where those two outer ends cross: ${formatCellList(elims.map((e) => e.cell))}.` },
                ],
              },
            };
          }
        }
      }
    }
  }
  return null;
}

function findEmptyRectangle(state: SolverBoardState): SolveStep | null {
  for (let d = 1; d <= 9; d++) {
    const m = bit(d);

    const rowLinks: Array<{ r: number; c1: number; c2: number }> = [];
    const colLinks: Array<{ c: number; r1: number; r2: number }> = [];
    for (let r = 0; r < 9; r++) {
      const cells = ROWS[r]!.filter((cell) => (state.cands[cell]! & m) !== 0);
      if (cells.length === 2) {
        rowLinks.push({ r, c1: COL_OF[cells[0]!]!, c2: COL_OF[cells[1]!]! });
      }
    }
    for (let c = 0; c < 9; c++) {
      const cells = COLS[c]!.filter((cell) => (state.cands[cell]! & m) !== 0);
      if (cells.length === 2) {
        colLinks.push({ c, r1: ROW_OF[cells[0]!]!, r2: ROW_OF[cells[1]!]! });
      }
    }

    for (let b = 0; b < 9; b++) {
      const bCells = BOXES[b]!.filter((cell) => (state.cands[cell]! & m) !== 0);
      if (bCells.length < 2) continue;

      const br0 = Math.floor(b / 3) * 3;
      const bc0 = (b % 3) * 3;

      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const erRow = br0 + dr;
          const erCol = bc0 + dc;
          let validER = true;
          let hasRowOnly = false;
          let hasColOnly = false;
          for (const cell of bCells) {
            const inR = ROW_OF[cell] === erRow;
            const inC = COL_OF[cell] === erCol;
            if (!inR && !inC) {
              validER = false;
              break;
            }
            if (inR && !inC) hasRowOnly = true;
            if (inC && !inR) hasColOnly = true;
          }
          if (!validER || !hasRowOnly || !hasColOnly) continue;

          const erPivot = erRow * 9 + erCol;

          for (const link of colLinks) {
            if (link.c >= bc0 && link.c < bc0 + 3) continue;
            let otherRow = -1;
            let alignedCell = -1;
            let freeCell = -1;
            if (link.r1 === erRow && (link.r2 < br0 || link.r2 >= br0 + 3)) {
              otherRow = link.r2;
              alignedCell = link.r1 * 9 + link.c;
              freeCell = link.r2 * 9 + link.c;
            } else if (link.r2 === erRow && (link.r1 < br0 || link.r1 >= br0 + 3)) {
              otherRow = link.r1;
              alignedCell = link.r2 * 9 + link.c;
              freeCell = link.r1 * 9 + link.c;
            }
            if (otherRow === -1) continue;

            const target = otherRow * 9 + erCol;
            if ((state.cands[target]! & m) !== 0) {
              return {
                technique: 'empty-rectangle',
                name: 'Empty Rectangle',
                tier: 'expert',
                score: 185,
                nudge: `Look at the L-shape of ${d}s in Box ${b + 1} paired with the 2-spot column Col ${link.c + 1}.`,
                description: `Empty Rectangle on ${d} in Box ${b + 1} with Col ${link.c + 1} (${cellLabel(alignedCell)}, ${cellLabel(freeCell)}) removes ${d} from ${cellLabel(target)}.`,
                focusCells: [alignedCell, freeCell],
                secondaryCells: bCells,
                digit: d,
                placements: [],
                eliminations: [{ cell: target, digit: d }],
                visual: {
                  evidenceCells: [alignedCell, freeCell],
                  supportCells: bCells,
                  resultCells: [target],
                  unitHighlights: [{ kind: 'box', index: b, role: 'base' }],
                  links: [
                    { fromCell: freeCell, toCell: alignedCell, kind: 'strong', digit: d },
                    { fromCell: alignedCell, toCell: erPivot, kind: 'weak', digit: d },
                    { fromCell: erPivot, toCell: target, kind: 'weak', digit: d },
                  ],
                  candidateHighlights: [
                    { cell: freeCell, digit: d, role: 'primary' },
                    { cell: alignedCell, digit: d, role: 'primary' },
                    ...bCells.map((cell) => ({ cell, digit: d, role: 'secondary' as const })),
                    { cell: target, digit: d, role: 'eliminate' },
                  ],
                  walkthrough: [
                    { label: '1. Spot the L-shape', text: `In Box ${b + 1}, every ${d} sits on Row ${erRow + 1} or Col ${erCol + 1}. Outside the box, Col ${link.c + 1} has only 2 spots for ${d}: ${cellLabel(alignedCell)} and ${cellLabel(freeCell)}.` },
                    { label: '2. Test both cases', text: `If ${cellLabel(freeCell)} is ${d}, it rules out ${cellLabel(target)} directly. If ${cellLabel(alignedCell)} is ${d}, it clears Row ${erRow + 1} in Box ${b + 1}, pushing Box ${b + 1}'s ${d} into Col ${erCol + 1}.` },
                    { label: '3. Remove extra', text: `Either way ${cellLabel(target)} sees a ${d}, so remove ${d} from ${cellLabel(target)}.` },
                  ],
                },
              };
            }
          }

          for (const link of rowLinks) {
            if (link.r >= br0 && link.r < br0 + 3) continue;
            let otherCol = -1;
            let alignedCell = -1;
            let freeCell = -1;
            if (link.c1 === erCol && (link.c2 < bc0 || link.c2 >= bc0 + 3)) {
              otherCol = link.c2;
              alignedCell = link.r * 9 + link.c1;
              freeCell = link.r * 9 + link.c2;
            } else if (link.c2 === erCol && (link.c1 < bc0 || link.c1 >= bc0 + 3)) {
              otherCol = link.c1;
              alignedCell = link.r * 9 + link.c2;
              freeCell = link.r * 9 + link.c1;
            }
            if (otherCol === -1) continue;

            const target = erRow * 9 + otherCol;
            if ((state.cands[target]! & m) !== 0) {
              return {
                technique: 'empty-rectangle',
                name: 'Empty Rectangle',
                tier: 'expert',
                score: 185,
                nudge: `Look at the L-shape of ${d}s in Box ${b + 1} paired with the 2-spot row Row ${link.r + 1}.`,
                description: `Empty Rectangle on ${d} in Box ${b + 1} with Row ${link.r + 1} (${cellLabel(alignedCell)}, ${cellLabel(freeCell)}) removes ${d} from ${cellLabel(target)}.`,
                focusCells: [alignedCell, freeCell],
                secondaryCells: bCells,
                digit: d,
                placements: [],
                eliminations: [{ cell: target, digit: d }],
                visual: {
                  evidenceCells: [alignedCell, freeCell],
                  supportCells: bCells,
                  resultCells: [target],
                  unitHighlights: [{ kind: 'box', index: b, role: 'base' }],
                  links: [
                    { fromCell: freeCell, toCell: alignedCell, kind: 'strong', digit: d },
                    { fromCell: alignedCell, toCell: erPivot, kind: 'weak', digit: d },
                    { fromCell: erPivot, toCell: target, kind: 'weak', digit: d },
                  ],
                  candidateHighlights: [
                    { cell: freeCell, digit: d, role: 'primary' },
                    { cell: alignedCell, digit: d, role: 'primary' },
                    ...bCells.map((cell) => ({ cell, digit: d, role: 'secondary' as const })),
                    { cell: target, digit: d, role: 'eliminate' },
                  ],
                  walkthrough: [
                    { label: '1. Spot the L-shape', text: `In Box ${b + 1}, every ${d} sits on Row ${erRow + 1} or Col ${erCol + 1}. Outside the box, Row ${link.r + 1} has only 2 spots for ${d}: ${cellLabel(alignedCell)} and ${cellLabel(freeCell)}.` },
                    { label: '2. Test both cases', text: `If ${cellLabel(freeCell)} is ${d}, it rules out ${cellLabel(target)} directly. If ${cellLabel(alignedCell)} is ${d}, Box ${b + 1}'s ${d} is forced onto Row ${erRow + 1}, which also rules out ${cellLabel(target)}.` },
                    { label: '3. Remove extra', text: `Either way ${cellLabel(target)} cannot be ${d}.` },
                  ],
                },
              };
            }
          }
        }
      }
    }
  }
  return null;
}

// ============================================================================
// TIER 5: WINGS, UNIQUENESS & SWORDFISH (Extreme)
// ============================================================================

function findXYWing(state: SolverBoardState): SolveStep | null {
  const bivalues: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (popcount(state.cands[i]!) === 2) bivalues.push(i);
  }

  for (const pivot of bivalues) {
    const pMask = state.cands[pivot]!;
    const [a, b] = maskToDigits(pMask) as [number, number];
    const bitA = bit(a);
    const bitB = bit(b);

    const pincersA: Array<{ cell: number; c: number }> = [];
    const pincersB: Array<{ cell: number; c: number }> = [];

    for (const peer of PEERS[pivot]!) {
      const m = state.cands[peer]!;
      if (popcount(m) !== 2) continue;
      if ((m & bitA) !== 0 && (m & bitB) === 0) {
        pincersA.push({ cell: peer, c: lowestDigit(m ^ bitA) });
      } else if ((m & bitB) !== 0 && (m & bitA) === 0) {
        pincersB.push({ cell: peer, c: lowestDigit(m ^ bitB) });
      }
    }

    for (const p1 of pincersA) {
      for (const p2 of pincersB) {
        if (p1.c !== p2.c || p1.cell === p2.cell) continue;
        const cDigit = p1.c;
        const bitC = bit(cDigit);
        const elims: CellDigit[] = [];
        for (let cell = 0; cell < 81; cell++) {
          if (cell === pivot || cell === p1.cell || cell === p2.cell) continue;
          if ((state.cands[cell]! & bitC) !== 0 && sees(cell, p1.cell) && sees(cell, p2.cell)) {
            elims.push({ cell, digit: cDigit });
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'xy-wing',
            name: 'XY-Wing',
            tier: 'extreme',
            score: 210,
            nudge: `Look for a 2-candidate pivot {${a},${b}} connected to two wings that both share ${cDigit}.`,
            description: `XY-Wing pivot ${cellLabel(pivot)} {${a},${b}} with wings ${cellLabel(p1.cell)} {${a},${cDigit}} and ${cellLabel(p2.cell)} {${b},${cDigit}} removes ${cDigit} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: [pivot, p1.cell, p2.cell],
            secondaryCells: [],
            digit: cDigit,
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: [pivot],
              supportCells: [p1.cell, p2.cell],
              resultCells: elims.map((e) => e.cell),
              links: [
                { fromCell: pivot, toCell: p1.cell, kind: 'wing', digit: a },
                { fromCell: pivot, toCell: p2.cell, kind: 'wing', digit: b },
              ],
              candidateHighlights: [
                { cell: pivot, digit: a, role: 'primary' },
                { cell: pivot, digit: b, role: 'primary' },
                { cell: p1.cell, digit: a, role: 'secondary' },
                { cell: p1.cell, digit: cDigit, role: 'colorA' },
                { cell: p2.cell, digit: b, role: 'secondary' },
                { cell: p2.cell, digit: cDigit, role: 'colorA' },
                ...elims.map((e) => ({ cell: e.cell, digit: cDigit, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Spot pivot & wings', text: `${cellLabel(pivot)} has only {${a},${b}} and shares a house with both ${cellLabel(p1.cell)} {${a},${cDigit}} and ${cellLabel(p2.cell)} {${b},${cDigit}}.` },
                { label: '2. Test both choices', text: `If ${cellLabel(pivot)} is ${a}, then ${cellLabel(p1.cell)} must be ${cDigit}. If ${cellLabel(pivot)} is ${b}, then ${cellLabel(p2.cell)} must be ${cDigit}. Either way, one wing is ${cDigit}.` },
                { label: '3. Remove shared digit', text: `Any square sharing a row, column, or box with both wings can't be ${cDigit}: remove ${cDigit} from ${formatCellList(elims.map((e) => e.cell))}.` },
              ],
            },
          };
        }
      }
    }
  }
  return null;
}

function findXYZWing(state: SolverBoardState): SolveStep | null {
  for (let pivot = 0; pivot < 81; pivot++) {
    const pMask = state.cands[pivot]!;
    if (popcount(pMask) !== 3) continue;

    const bPeers = PEERS[pivot]!.filter(
      (p) => popcount(state.cands[p]!) === 2 && (state.cands[p]! & pMask) === state.cands[p]!
    );
    if (bPeers.length < 2) continue;

    for (let i = 0; i < bPeers.length; i++) {
      for (let j = i + 1; j < bPeers.length; j++) {
        const p1 = bPeers[i]!;
        const p2 = bPeers[j]!;
        const m1 = state.cands[p1]!;
        const m2 = state.cands[p2]!;
        if ((m1 | m2) !== pMask) continue;
        const shared = m1 & m2;
        if (popcount(shared) !== 1) continue;
        const z = lowestDigit(shared);

        const elims: CellDigit[] = [];
        for (let cell = 0; cell < 81; cell++) {
          if (cell === pivot || cell === p1 || cell === p2) continue;
          if (
            (state.cands[cell]! & shared) !== 0 &&
            sees(cell, pivot) &&
            sees(cell, p1) &&
            sees(cell, p2)
          ) {
            elims.push({ cell, digit: z });
          }
        }
        if (elims.length > 0) {
          const x = lowestDigit(m1 ^ shared);
          const y = lowestDigit(m2 ^ shared);
          return {
            technique: 'xyz-wing',
            name: 'XYZ-Wing',
            tier: 'extreme',
            score: 230,
            nudge: `Look for a 3-candidate pivot {${maskToDigits(pMask).join(',')}} connected to two 2-candidate wings.`,
            description: `XYZ-Wing pivot ${cellLabel(pivot)} {${x},${y},${z}} with wings ${cellLabel(p1)} and ${cellLabel(p2)} removes ${z} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: [pivot, p1, p2],
            secondaryCells: [],
            digit: z,
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: [pivot],
              supportCells: [p1, p2],
              resultCells: elims.map((e) => e.cell),
              links: [
                { fromCell: pivot, toCell: p1, kind: 'wing', digit: x },
                { fromCell: pivot, toCell: p2, kind: 'wing', digit: y },
              ],
              candidateHighlights: [
                { cell: pivot, digit: x, role: 'primary' },
                { cell: pivot, digit: y, role: 'primary' },
                { cell: pivot, digit: z, role: 'colorA' },
                { cell: p1, digit: x, role: 'secondary' },
                { cell: p1, digit: z, role: 'colorA' },
                { cell: p2, digit: y, role: 'secondary' },
                { cell: p2, digit: z, role: 'colorA' },
                ...elims.map((e) => ({ cell: e.cell, digit: z, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Spot the 3-way wing', text: `Pivot ${cellLabel(pivot)} {${x},${y},${z}} connects to ${cellLabel(p1)} {${x},${z}} and ${cellLabel(p2)} {${y},${z}}.` },
                { label: '2. All 3 options place ' + z, text: `If pivot is ${x}, ${cellLabel(p1)} is ${z}. If pivot is ${y}, ${cellLabel(p2)} is ${z}. Otherwise pivot itself is ${z}. One of the three must be ${z}.` },
                { label: '3. Remove ' + z, text: `Remove ${z} from any square that shares a house with all three cells: ${formatCellList(elims.map((e) => e.cell))}.` },
              ],
            },
          };
        }
      }
    }
  }
  return null;
}

function findWWing(state: SolverBoardState): SolveStep | null {
  const bivalues: number[] = [];
  for (let i = 0; i < 81; i++) {
    if (popcount(state.cands[i]!) === 2) bivalues.push(i);
  }
  if (bivalues.length < 2) return null;

  const strongLinks: Array<Array<[number, number]>> = Array.from({ length: 10 }, () => []);
  for (let d = 1; d <= 9; d++) {
    const m = bit(d);
    for (const unit of ALL_UNITS) {
      const cells = unit.cells.filter((c) => (state.cands[c]! & m) !== 0);
      if (cells.length === 2) {
        strongLinks[d]!.push([cells[0]!, cells[1]!]);
      }
    }
  }

  for (let i = 0; i < bivalues.length; i++) {
    for (let j = i + 1; j < bivalues.length; j++) {
      const u = bivalues[i]!;
      const v = bivalues[j]!;
      if (state.cands[u] !== state.cands[v]) continue;
      if (sees(u, v)) continue;

      const [d1, d2] = maskToDigits(state.cands[u]!) as [number, number];

      for (const [linkDigit, elimDigit] of [
        [d1, d2],
        [d2, d1],
      ] as Array<[number, number]>) {
        const bitElim = bit(elimDigit);
        const elims: CellDigit[] = [];
        for (let cell = 0; cell < 81; cell++) {
          if (cell === u || cell === v) continue;
          if ((state.cands[cell]! & bitElim) !== 0 && sees(cell, u) && sees(cell, v)) {
            elims.push({ cell, digit: elimDigit });
          }
        }
        if (elims.length === 0) continue;

        for (const [s1, s2] of strongLinks[linkDigit]!) {
          if (s1 === u || s1 === v || s2 === u || s2 === v) continue;
          let endU = -1;
          let endV = -1;
          if (sees(u, s1) && sees(v, s2)) {
            endU = s1;
            endV = s2;
          } else if (sees(u, s2) && sees(v, s1)) {
            endU = s2;
            endV = s1;
          }
          if (endU !== -1 && endV !== -1) {
            return {
              technique: 'w-wing',
              name: 'W-Wing',
              tier: 'extreme',
              score: 245,
              nudge: `Find two matching {${d1},${d2}} squares linked by a 2-spot pair of ${linkDigit}s.`,
              description: `W-Wing on {${d1},${d2}} (${cellLabel(u)}, ${cellLabel(v)}) bridged by ${linkDigit}s at ${cellLabel(endU)}–${cellLabel(endV)} removes ${elimDigit} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells: [u, v],
              secondaryCells: [endU, endV],
              digit: elimDigit,
              placements: [],
              eliminations: elims,
              visual: {
                evidenceCells: [u, v],
                supportCells: [endU, endV],
                resultCells: elims.map((e) => e.cell),
                links: [
                  { fromCell: u, toCell: endU, kind: 'weak', digit: linkDigit },
                  { fromCell: endU, toCell: endV, kind: 'strong', digit: linkDigit },
                  { fromCell: endV, toCell: v, kind: 'weak', digit: linkDigit },
                ],
                candidateHighlights: [
                  { cell: u, digit: elimDigit, role: 'primary' },
                  { cell: u, digit: linkDigit, role: 'secondary' },
                  { cell: v, digit: elimDigit, role: 'primary' },
                  { cell: v, digit: linkDigit, role: 'secondary' },
                  { cell: endU, digit: linkDigit, role: 'colorA' },
                  { cell: endV, digit: linkDigit, role: 'colorA' },
                  ...elims.map((e) => ({ cell: e.cell, digit: elimDigit, role: 'eliminate' as const })),
                ],
                walkthrough: [
                  { label: '1. Spot twin pairs', text: `${cellLabel(u)} and ${cellLabel(v)} both allow only {${d1},${d2}}. Between them, ${cellLabel(endU)} and ${cellLabel(endV)} are the only two places for ${linkDigit} in their house.` },
                  { label: '2. Why both can\'t be ' + linkDigit, text: `If both ${cellLabel(u)} and ${cellLabel(v)} were ${linkDigit}, they would block both ${cellLabel(endU)} and ${cellLabel(endV)}, leaving no spot for ${linkDigit}. So at least one twin must be ${elimDigit}.` },
                  { label: '3. Remove ' + elimDigit, text: `Remove ${elimDigit} from any square reaching both twins: ${formatCellList(elims.map((e) => e.cell))}.` },
                ],
              },
            };
          }
        }
      }
    }
  }
  return null;
}

function findUniqueRectangleType1(state: SolverBoardState): SolveStep | null {
  for (let r1 = 0; r1 < 9; r1++) {
    for (let r2 = r1 + 1; r2 < 9; r2++) {
      for (let c1 = 0; c1 < 9; c1++) {
        for (let c2 = c1 + 1; c2 < 9; c2++) {
          const corners = [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2];
          const boxes = new Set(corners.map((x) => BOX_OF[x]!));
          if (boxes.size !== 2) continue;
          if (corners.some((x) => state.board[x] !== 0)) continue;

          const bvs = corners.filter((x) => popcount(state.cands[x]!) === 2);
          if (bvs.length !== 3) continue;
          const pairMask = state.cands[bvs[0]!]!;
          if (state.cands[bvs[1]!] !== pairMask || state.cands[bvs[2]!] !== pairMask) continue;

          const roof = corners.find((x) => !bvs.includes(x))!;
          const roofMask = state.cands[roof]!;
          if ((roofMask & pairMask) === pairMask && roofMask !== pairMask) {
            const [a, b] = maskToDigits(pairMask) as [number, number];
            const [tl, tr, bl, br] = corners as [number, number, number, number];
            return {
              technique: 'unique-rectangle',
              name: 'Unique Rectangle',
              tier: 'extreme',
              score: 255,
              nudge: `Look for a 4-corner rectangle across 2 boxes where 3 corners are exact {${a},${b}} pairs.`,
              description: `Unique Rectangle on {${a},${b}} across ${formatCellList(corners)}: remove ${a} and ${b} from ${cellLabel(roof)} so the puzzle stays unique.`,
              focusCells: bvs,
              secondaryCells: [],
              placements: [],
              eliminations: [
                { cell: roof, digit: a },
                { cell: roof, digit: b },
              ],
              visual: {
                evidenceCells: bvs,
                resultCells: [roof],
                links: [
                  { fromCell: tl, toCell: tr, kind: 'fish' },
                  { fromCell: tr, toCell: br, kind: 'fish' },
                  { fromCell: br, toCell: bl, kind: 'fish' },
                  { fromCell: bl, toCell: tl, kind: 'fish' },
                ],
                candidateHighlights: [
                  ...bvs.flatMap((cell) => [
                    { cell, digit: a, role: 'secondary' as const },
                    { cell, digit: b, role: 'secondary' as const },
                  ]),
                  { cell: roof, digit: a, role: 'eliminate' },
                  { cell: roof, digit: b, role: 'eliminate' },
                  ...maskToDigits(roofMask & ~pairMask).map((d) => ({
                    cell: roof,
                    digit: d,
                    role: 'primary' as const,
                  })),
                ],
                walkthrough: [
                  { label: '1. Spot the rectangle', text: `Three corners (${formatCellList(bvs)}) across 2 boxes only allow {${a},${b}}, while the 4th corner ${cellLabel(roof)} also has extra options.` },
                  { label: '2. Why it works', text: `If ${cellLabel(roof)} took ${a} or ${b}, the 4 corners could swap ${a} and ${b} freely, giving two valid solutions. Valid Sudokus only have one.` },
                  { label: '3. Remove the pair', text: `Remove ${a} and ${b} from ${cellLabel(roof)}.` },
                ],
              },
            };
          }
        }
      }
    }
  }
  return null;
}

function findBugPlusOne(state: SolverBoardState): SolveStep | null {
  let triCell = -1;
  let unsolvedCount = 0;
  for (let i = 0; i < 81; i++) {
    if (state.board[i] !== 0) continue;
    unsolvedCount++;
    const pc = popcount(state.cands[i]!);
    if (pc === 2) continue;
    if (pc === 3 && triCell === -1) {
      triCell = i;
    } else {
      return null;
    }
  }
  if (triCell === -1 || unsolvedCount < 5) return null;

  const digits = maskToDigits(state.cands[triCell]!);
  const rUnit = ROWS[ROW_OF[triCell]!]!;
  const cUnit = COLS[COL_OF[triCell]!]!;
  const bUnit = BOXES[BOX_OF[triCell]!]!;

  const countInUnit = (unit: number[], d: number): number => {
    const m = bit(d);
    let cnt = 0;
    for (const c of unit) {
      if ((state.cands[c]! & m) !== 0) cnt++;
    }
    return cnt;
  };

  let targetDigit = -1;
  for (const d of digits) {
    const cr = countInUnit(rUnit, d);
    const cc = countInUnit(cUnit, d);
    const cb = countInUnit(bUnit, d);
    if (cr === 3 && cc === 3 && cb === 3) {
      if (targetDigit !== -1) return null;
      targetDigit = d;
    } else if (cr !== 2 || cc !== 2 || cb !== 2) {
      return null;
    }
  }

  if (targetDigit === -1) return null;

  return {
    technique: 'bug-plus-one',
    name: 'BUG+1',
    tier: 'extreme',
    score: 260,
    nudge: `Every open square is down to 2 options except ${cellLabel(triCell)}.`,
    description: `${cellLabel(triCell)} is the only square with 3 candidates; it must be ${targetDigit} to keep the solution unique.`,
    focusCells: [triCell],
    secondaryCells: [],
    digit: targetDigit,
    placements: [{ cell: triCell, digit: targetDigit }],
    eliminations: [],
    visual: {
      evidenceCells: [triCell],
      resultCells: [triCell],
      candidateHighlights: digits.map((d) => ({
        cell: triCell,
        digit: d,
        role: d === targetDigit ? ('place' as const) : ('secondary' as const),
      })),
      walkthrough: [
        { label: '1. One square breaks the tie', text: `Every remaining square has 2 possibilities except ${cellLabel(triCell)} {${digits.join(',')}}.` },
        { label: '2. Keep one unique solution', text: `Only ${targetDigit} appears 3 times in ${cellLabel(triCell)}'s row, column, and box. Leaving it out would leave every number paired twice (two solutions).` },
        { label: '3. Place the extra digit', text: `Put ${targetDigit} in ${cellLabel(triCell)}.` },
      ],
    },
  };
}

// ============================================================================
// TIER 6: COLORING & CHAINS (Diabolical)
// ============================================================================

function buildStrongGraphForDigit(state: SolverBoardState, d: number): Map<number, Set<number>> {
  const m = bit(d);
  const adj = new Map<number, Set<number>>();
  for (const unit of ALL_UNITS) {
    const cells = unit.cells.filter((c) => (state.cands[c]! & m) !== 0);
    if (cells.length === 2) {
      const [a, b] = cells as [number, number];
      if (!adj.has(a)) adj.set(a, new Set());
      if (!adj.has(b)) adj.set(b, new Set());
      adj.get(a)!.add(b);
      adj.get(b)!.add(a);
    }
  }
  return adj;
}

function findSimpleColoring(state: SolverBoardState): SolveStep | null {
  for (let d = 1; d <= 9; d++) {
    const m = bit(d);
    const adj = buildStrongGraphForDigit(state, d);
    const visited = new Set<number>();

    for (const start of adj.keys()) {
      if (visited.has(start)) continue;
      const color = new Map<number, 0 | 1>();
      const queue: number[] = [start];
      color.set(start, 0);
      visited.add(start);
      const group0: number[] = [start];
      const group1: number[] = [];
      const treeLinks: VisualLink[] = [];

      while (queue.length > 0) {
        const u = queue.shift()!;
        const cu = color.get(u)!;
        const nextC: 0 | 1 = cu === 0 ? 1 : 0;
        for (const v of adj.get(u) ?? []) {
          if (!color.has(v)) {
            color.set(v, nextC);
            visited.add(v);
            treeLinks.push({ fromCell: u, toCell: v, kind: 'strong', digit: d });
            if (nextC === 0) group0.push(v);
            else group1.push(v);
            queue.push(v);
          }
        }
      }

      if (group0.length + group1.length < 3) continue;

      for (const [badGroup, otherGroup] of [
        [group0, group1],
        [group1, group0],
      ] as Array<[number[], number[]]>) {
        let conflictPair: [number, number] | null = null;
        for (let i = 0; i < badGroup.length && !conflictPair; i++) {
          for (let j = i + 1; j < badGroup.length; j++) {
            if (sees(badGroup[i]!, badGroup[j]!)) {
              conflictPair = [badGroup[i]!, badGroup[j]!];
              break;
            }
          }
        }
        if (conflictPair) {
          return {
            technique: 'simple-coloring',
            name: 'Simple Coloring (Wrap)',
            tier: 'diabolical',
            score: 320,
            nudge: `Alternate two colors across 2-spot houses of ${d} — one color runs into itself.`,
            description: `Simple Coloring on ${d}: two pink squares (${cellLabel(conflictPair[0])}, ${cellLabel(conflictPair[1])}) share a house, so remove ${d} from all pink squares (${formatCellList(badGroup)}).`,
            focusCells: [...otherGroup, ...badGroup],
            secondaryCells: [],
            digit: d,
            placements: [],
            eliminations: badGroup.map((cell) => ({ cell, digit: d })),
            visual: {
              evidenceCells: [...otherGroup, ...badGroup],
              resultCells: badGroup,
              links: [
                ...treeLinks,
                { fromCell: conflictPair[0], toCell: conflictPair[1], kind: 'weak', digit: d },
              ],
              // Keep colorA (blue) AND colorB (pink) visible at Stage 1 & 2, plus eliminate tags at Stage 3!
              candidateHighlights: [
                ...otherGroup.map((cell) => ({ cell, digit: d, role: 'colorA' as const })),
                ...badGroup.map((cell) => ({ cell, digit: d, role: 'colorB' as const })),
                ...badGroup.map((cell) => ({ cell, digit: d, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Color the pairs', text: `Link houses that have only 2 spots for ${d}, alternating blue and pink. Either every blue square is ${d}, or every pink square is ${d}.` },
                { label: '2. Spot the clash', text: `Two pink squares — ${cellLabel(conflictPair[0])} and ${cellLabel(conflictPair[1])} — share a row, column, or box. They can't both be ${d}.` },
                { label: '3. Remove the broken color', text: `Pink is impossible, so remove ${d} from every pink square: ${formatCellList(badGroup)}.` },
              ],
            },
          };
        }
      }

      const elims: CellDigit[] = [];
      for (let cell = 0; cell < 81; cell++) {
        if (color.has(cell) || (state.cands[cell]! & m) === 0) continue;
        const sees0 = group0.some((x) => sees(cell, x));
        const sees1 = group1.some((x) => sees(cell, x));
        if (sees0 && sees1) {
          elims.push({ cell, digit: d });
        }
      }
      if (elims.length > 0) {
        return {
          technique: 'simple-coloring',
          name: 'Simple Coloring (Trap)',
          tier: 'diabolical',
          score: 320,
          nudge: `Alternate blue and pink across 2-spot houses of ${d} — an uncolored square sees both colors.`,
          description: `Simple Coloring on ${d}: ${formatCellList(elims.map((e) => e.cell))} reaches both blue and pink squares, so remove ${d}.`,
          focusCells: [...group0, ...group1],
          secondaryCells: [],
          digit: d,
          placements: [],
          eliminations: elims,
          visual: {
            evidenceCells: [...group0, ...group1],
            resultCells: elims.map((e) => e.cell),
            links: treeLinks,
            candidateHighlights: [
              ...group0.map((cell) => ({ cell, digit: d, role: 'colorA' as const })),
              ...group1.map((cell) => ({ cell, digit: d, role: 'colorB' as const })),
              ...elims.map((e) => ({ cell: e.cell, digit: d, role: 'eliminate' as const })),
            ],
            walkthrough: [
              { label: '1. Color the pairs', text: `Follow 2-spot houses of ${d}, alternating blue and pink. One of the two colors must hold ${d}.` },
              { label: '2. Spot the trap', text: `${formatCellList(elims.map((e) => e.cell))} shares a house with a blue square AND a pink square.` },
              { label: '3. Remove trapped ' + d, text: `Whichever color wins, ${formatCellList(elims.map((e) => e.cell))} can't be ${d}.` },
            ],
          },
        };
      }
    }
  }
  return null;
}

function findXChain(state: SolverBoardState): SolveStep | null {
  for (let d = 1; d <= 9; d++) {
    const m = bit(d);
    const strongAdj = buildStrongGraphForDigit(state, d);
    if (strongAdj.size < 4) continue;

    const candCells: number[] = [];
    for (let i = 0; i < 81; i++) {
      if ((state.cands[i]! & m) !== 0) candCells.push(i);
    }

    for (const start of strongAdj.keys()) {
      const visited = new Uint8Array(162);
      const parent = new Int16Array(162).fill(-1);
      const depthArr = new Uint8Array(162);

      const startKey = start * 2;
      visited[startKey] = 1;
      const queue: number[] = [startKey];

      while (queue.length > 0) {
        const key = queue.shift()!;
        const depth = depthArr[key]!;
        if (depth >= 9) continue;

        const u = key >> 1;
        const isOn = (key & 1) === 1;

        if (!isOn) {
          const neighbors = strongAdj.get(u);
          if (!neighbors) continue;
          for (const v of neighbors) {
            const nextKey = v * 2 + 1;
            const nextDepth = depth + 1;

            if (nextDepth >= 3) {
              const buildChainVisual = (endCell: number, elims: CellDigit[]) => {
                const keys: number[] = [endCell * 2 + 1];
                let cur = key;
                while (cur !== -1) {
                  keys.push(cur);
                  cur = parent[cur]!;
                }
                keys.reverse();
                const links: VisualLink[] = [];
                const candHighlights: CandidateHighlight[] = [];
                for (let idx = 0; idx < keys.length; idx++) {
                  const k = keys[idx]!;
                  const cell = k >> 1;
                  const on = (k & 1) === 1;
                  if (idx === 0 || idx === keys.length - 1) {
                    candHighlights.push({ cell, digit: d, role: 'primary' });
                  } else {
                    candHighlights.push({ cell, digit: d, role: on ? 'colorA' : 'colorB' });
                  }
                  if (idx < keys.length - 1) {
                    const nextC = keys[idx + 1]! >> 1;
                    links.push({
                      fromCell: cell,
                      toCell: nextC,
                      kind: on ? 'weak' : 'strong',
                      digit: d,
                    });
                  }
                }
                for (const e of elims) {
                  candHighlights.push({ cell: e.cell, digit: d, role: 'eliminate' });
                }
                return { chainCells: keys.map((k) => k >> 1), links, candHighlights };
              };

              if (v === start) {
                const { chainCells, links, candHighlights } = buildChainVisual(v, []);
                candHighlights.push({ cell: start, digit: d, role: 'place' });
                return {
                  technique: 'x-chain',
                  name: 'X-Chain',
                  tier: 'diabolical',
                  score: 380,
                  nudge: `Follow an alternating chain of ${d}s starting at ${cellLabel(start)}.`,
                  description: `X-Chain loop on ${d} forces ${cellLabel(start)} to be ${d}.`,
                  focusCells: [start],
                  secondaryCells: [...new Set(chainCells)],
                  digit: d,
                  placements: [{ cell: start, digit: d }],
                  eliminations: [],
                  visual: {
                    evidenceCells: [start],
                    supportCells: [...new Set(chainCells)],
                    resultCells: [start],
                    links,
                    candidateHighlights: candHighlights,
                    walkthrough: [
                      { label: '1. Test the start', text: `Suppose ${cellLabel(start)} is not ${d}.` },
                      { label: '2. Follow the chain', text: `Stepping along solid (2-spot) and dashed (peer) links loops right back and forces ${cellLabel(start)} to be ${d}.` },
                      { label: '3. Place ' + d, text: `Because "not ${d}" leads to "${d}", ${cellLabel(start)} must be ${d}.` },
                    ],
                  },
                };
              }

              const elims: CellDigit[] = [];
              for (const x of candCells) {
                if (x === start || x === v) continue;
                if (sees(x, start) && sees(x, v)) {
                  elims.push({ cell: x, digit: d });
                }
              }
              if (elims.length > 0) {
                const { chainCells, links, candHighlights } = buildChainVisual(v, elims);
                return {
                  technique: 'x-chain',
                  name: 'X-Chain',
                  tier: 'diabolical',
                  score: 380,
                  nudge: `Trace an alternating chain on ${d} starting from ${cellLabel(start)}.`,
                  description: `X-Chain on ${d} (${cellLabel(start)} → ${cellLabel(v)}): one end must be ${d}, removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
                  focusCells: [start, v],
                  secondaryCells: [...new Set(chainCells)],
                  digit: d,
                  placements: [],
                  eliminations: elims,
                  visual: {
                    evidenceCells: [start, v],
                    supportCells: [...new Set(chainCells.filter((c) => c !== start && c !== v))],
                    resultCells: elims.map((e) => e.cell),
                    links,
                    candidateHighlights: candHighlights,
                    walkthrough: [
                      { label: '1. Spot the chain', text: `Follow ${d} from ${cellLabel(start)} to ${cellLabel(v)}, alternating solid (only 2 spots) and dashed (shared house) links.` },
                      { label: '2. Why one end holds ' + d, text: `If ${cellLabel(start)} isn't ${d}, the chain forces ${cellLabel(v)} to be ${d}. So at least one end must be ${d}.` },
                      { label: '3. Remove extras', text: `Remove ${d} from any square reaching both ends: ${formatCellList(elims.map((e) => e.cell))}.` },
                    ],
                  },
                };
              }
            }

            if (!visited[nextKey]) {
              visited[nextKey] = 1;
              parent[nextKey] = key;
              depthArr[nextKey] = nextDepth;
              queue.push(nextKey);
            }
          }
        } else {
          for (const v of PEERS[u]!) {
            if ((state.cands[v]! & m) === 0) continue;
            const nextKey = v * 2;
            if (!visited[nextKey]) {
              visited[nextKey] = 1;
              parent[nextKey] = key;
              depthArr[nextKey] = depth + 1;
              queue.push(nextKey);
            }
          }
        }
      }
    }
  }
  return null;
}

function findXYChain(state: SolverBoardState): SolveStep | null {
  const bivalues: number[] = [];
  const isBivalue = new Uint8Array(81);
  for (let i = 0; i < 81; i++) {
    if (popcount(state.cands[i]!) === 2) {
      bivalues.push(i);
      isBivalue[i] = 1;
    }
  }
  if (bivalues.length < 4) return null;

  for (const start of bivalues) {
    const [dA, dB] = maskToDigits(state.cands[start]!) as [number, number];

    for (const [targetDigit, forcedFirst] of [
      [dA, dB],
      [dB, dA],
    ] as Array<[number, number]>) {
      const targetBit = bit(targetDigit);
      const visited = new Uint8Array(810);
      const parent = new Int16Array(810).fill(-1);
      const depthArr = new Uint8Array(810);

      const startKey = start * 10 + forcedFirst;
      visited[startKey] = 1;
      const queue: number[] = [startKey];

      while (queue.length > 0) {
        const key = queue.shift()!;
        const depth = depthArr[key]!;
        if (depth >= 10) continue;

        const u = Math.floor(key / 10);
        const uDigit = key % 10;
        const uBit = bit(uDigit);

        for (const v of PEERS[u]!) {
          if (!isBivalue[v]) continue;
          const vMask = state.cands[v]!;
          if ((vMask & uBit) === 0) continue;
          const vForced = lowestDigit(vMask ^ uBit);
          const nextKey = v * 10 + vForced;
          const nextDepth = depth + 1;

          if (vForced === targetDigit && nextDepth >= 3) {
            const buildXYVisual = (elims: CellDigit[]) => {
              const keys: number[] = [nextKey];
              let cur = key;
              while (cur !== -1) {
                keys.push(cur);
                cur = parent[cur]!;
              }
              keys.reverse();
              const cells = keys.map((k) => Math.floor(k / 10));
              const links: VisualLink[] = [];
              const candHighlights: CandidateHighlight[] = [];
              for (let idx = 0; idx < keys.length; idx++) {
                const c = cells[idx]!;
                const forcedD = keys[idx]! % 10;
                const otherD = lowestDigit(state.cands[c]! ^ bit(forcedD));
                if (idx === 0) {
                  candHighlights.push({ cell: c, digit: targetDigit, role: 'primary' });
                  candHighlights.push({ cell: c, digit: forcedD, role: 'colorA' });
                } else if (idx === keys.length - 1) {
                  candHighlights.push({ cell: c, digit: targetDigit, role: 'primary' });
                  candHighlights.push({ cell: c, digit: otherD, role: 'colorB' });
                } else {
                  candHighlights.push({ cell: c, digit: otherD, role: 'colorB' });
                  candHighlights.push({ cell: c, digit: forcedD, role: 'colorA' });
                }
                if (idx < keys.length - 1) {
                  links.push({ fromCell: c, toCell: cells[idx + 1]!, kind: 'wing', digit: forcedD });
                }
              }
              for (const e of elims) {
                candHighlights.push({ cell: e.cell, digit: targetDigit, role: 'eliminate' });
              }
              return { cells, links, candHighlights };
            };

            if (v === start) {
              const { cells, links, candHighlights } = buildXYVisual([]);
              candHighlights.push({ cell: start, digit: targetDigit, role: 'place' });
              return {
                technique: 'xy-chain',
                name: 'XY-Chain',
                tier: 'diabolical',
                score: 420,
                nudge: `Follow a loop of 2-candidate squares starting at ${cellLabel(start)}.`,
                description: `XY-Chain loop forces ${cellLabel(start)} to be ${targetDigit}.`,
                focusCells: [start],
                secondaryCells: [...new Set(cells)],
                digit: targetDigit,
                placements: [{ cell: start, digit: targetDigit }],
                eliminations: [],
                visual: {
                  evidenceCells: [start],
                  supportCells: [...new Set(cells.filter((c) => c !== start))],
                  resultCells: [start],
                  links,
                  candidateHighlights: candHighlights,
                  walkthrough: [
                    { label: '1. Start the dominoes', text: `Suppose ${cellLabel(start)} is not ${targetDigit} — then it must be ${forcedFirst}.` },
                    { label: '2. Follow the chain', text: `Each 2-candidate square forces the next one around the loop until ${cellLabel(start)} must be ${targetDigit}.` },
                    { label: '3. Place ' + targetDigit, text: `Therefore ${cellLabel(start)} = ${targetDigit}.` },
                  ],
                },
              };
            }

            const elims: CellDigit[] = [];
            for (let x = 0; x < 81; x++) {
              if (x === start || x === v) continue;
              if ((state.cands[x]! & targetBit) !== 0 && sees(x, start) && sees(x, v)) {
                elims.push({ cell: x, digit: targetDigit });
              }
            }
            if (elims.length > 0) {
              const { cells, links, candHighlights } = buildXYVisual(elims);
              return {
                technique: 'xy-chain',
                name: 'XY-Chain',
                tier: 'diabolical',
                score: 420,
                nudge: `Link 2-candidate squares from ${cellLabel(start)} until ${targetDigit} pops up again.`,
                description: `XY-Chain (${cells.length} squares, ${cellLabel(start)} → ${cellLabel(v)}): one end must be ${targetDigit}, removing ${targetDigit} from ${formatCellList(elims.map((e) => e.cell))}.`,
                focusCells: [start, v],
                secondaryCells: [...new Set(cells)],
                digit: targetDigit,
                placements: [],
                eliminations: elims,
                visual: {
                  evidenceCells: [start, v],
                  supportCells: [...new Set(cells.filter((c) => c !== start && c !== v))],
                  resultCells: elims.map((e) => e.cell),
                  links,
                  candidateHighlights: candHighlights,
                  walkthrough: [
                    { label: '1. Spot the chain', text: `Follow ${cells.length} 2-candidate squares from ${cellLabel(start)} to ${cellLabel(v)} — both ends contain ${targetDigit}.` },
                    { label: '2. Tip the dominoes', text: `If ${cellLabel(start)} isn't ${targetDigit}, it becomes ${forcedFirst}, tipping each neighbor in turn until ${cellLabel(v)} must be ${targetDigit}.` },
                    { label: '3. Remove ' + targetDigit, text: `At least one end is ${targetDigit}, so remove ${targetDigit} from ${formatCellList(elims.map((e) => e.cell))}.` },
                  ],
                },
              };
            }
          }

          if (!visited[nextKey]) {
            visited[nextKey] = 1;
            parent[nextKey] = key;
            depthArr[nextKey] = nextDepth;
            queue.push(nextKey);
          }
        }
      }
    }
  }
  return null;
}

function findMedusa3D(state: SolverBoardState): SolveStep | null {
  const adj = new Map<number, Set<number>>();
  const addEdge = (a: number, b: number) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  for (let c = 0; c < 81; c++) {
    if (popcount(state.cands[c]!) === 2) {
      const [d1, d2] = maskToDigits(state.cands[c]!) as [number, number];
      addEdge(c * 9 + (d1 - 1), c * 9 + (d2 - 1));
    }
  }

  for (let d = 1; d <= 9; d++) {
    const m = bit(d);
    for (const unit of ALL_UNITS) {
      const cells = unit.cells.filter((c) => (state.cands[c]! & m) !== 0);
      if (cells.length === 2) {
        addEdge(cells[0]! * 9 + (d - 1), cells[1]! * 9 + (d - 1));
      }
    }
  }

  const visited = new Set<number>();

  const nodesConflict = (a: number, b: number): boolean => {
    const ca = Math.floor(a / 9);
    const da = (a % 9) + 1;
    const cb = Math.floor(b / 9);
    const db = (b % 9) + 1;
    if (ca === cb && da !== db) return true;
    if (da === db && sees(ca, cb)) return true;
    return false;
  };

  for (const start of adj.keys()) {
    if (visited.has(start)) continue;
    const color = new Map<number, 0 | 1>();
    const group0: number[] = [start];
    const group1: number[] = [];
    const links: VisualLink[] = [];
    color.set(start, 0);
    visited.add(start);
    const queue = [start];

    while (queue.length > 0) {
      const u = queue.shift()!;
      const nextC: 0 | 1 = color.get(u) === 0 ? 1 : 0;
      for (const v of adj.get(u) ?? []) {
        if (!color.has(v)) {
          color.set(v, nextC);
          visited.add(v);
          const cu = Math.floor(u / 9);
          const cv = Math.floor(v / 9);
          if (cu !== cv) {
            links.push({ fromCell: cu, toCell: cv, kind: 'strong', digit: (u % 9) + 1 });
          }
          if (nextC === 0) group0.push(v);
          else group1.push(v);
          queue.push(v);
        }
      }
    }

    if (group0.length + group1.length < 4) continue;

    for (const [bad, good] of [
      [group0, group1],
      [group1, group0],
    ] as Array<[number[], number[]]>) {
      let conflict = false;
      for (let i = 0; i < bad.length && !conflict; i++) {
        for (let j = i + 1; j < bad.length; j++) {
          if (nodesConflict(bad[i]!, bad[j]!)) {
            conflict = true;
            break;
          }
        }
      }
      if (conflict) {
        const elims = dedupeElims(bad.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1 })));
        const allCells = [...new Set([...good, ...bad].map((n) => Math.floor(n / 9)))];
        return {
          technique: 'medusa-3d',
          name: '3D Medusa',
          tier: 'diabolical',
          score: 460,
          nudge: `Color 2-candidate squares and 2-spot houses together — one color clashes with itself.`,
          description: `3D Medusa clash: two pink candidates conflict, eliminating all ${elims.length} pink candidates.`,
          focusCells: allCells,
          secondaryCells: [],
          placements: [],
          eliminations: elims,
          visual: {
            evidenceCells: allCells,
            resultCells: [...new Set(elims.map((e) => e.cell))],
            links: links.slice(0, 18),
            candidateHighlights: [
              ...good.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1, role: 'colorA' as const })),
              ...bad.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1, role: 'colorB' as const })),
              ...elims.map((e) => ({ cell: e.cell, digit: e.digit, role: 'eliminate' as const })),
            ],
            walkthrough: [
              { label: '1. Color across digits', text: `Alternate blue and pink across both 2-candidate squares and 2-spot houses. Either all blue candidates are true or all pink ones are.` },
              { label: '2. Spot the clash', text: `Two pink candidates clash in the same square or house, so pink cannot be true.` },
              { label: '3. Remove pink', text: `Remove all ${elims.length} pink candidates.` },
            ],
          },
        };
      }
    }

    const trapElims: CellDigit[] = [];
    for (let c = 0; c < 81; c++) {
      if (state.board[c] !== 0) continue;
      for (const d of maskToDigits(state.cands[c]!)) {
        const node = c * 9 + (d - 1);
        if (color.has(node)) continue;
        const sees0 = group0.some((n) => nodesConflict(node, n));
        const sees1 = group1.some((n) => nodesConflict(node, n));
        if (sees0 && sees1) {
          trapElims.push({ cell: c, digit: d });
        }
      }
    }
    if (trapElims.length > 0) {
      const deduped = dedupeElims(trapElims);
      const clusterCells = [...new Set([...group0, ...group1].map((n) => Math.floor(n / 9)))];
      const targetCells = [...new Set(deduped.map((e) => e.cell))];
      return {
        technique: 'medusa-3d',
        name: '3D Medusa',
        tier: 'diabolical',
        score: 460,
        nudge: `Color 2-candidate squares and 2-spot houses together — an uncolored candidate sees both colors.`,
        description: `3D Medusa removes candidates in ${formatCellList(targetCells)} that clash with both blue and pink.`,
        focusCells: clusterCells,
        secondaryCells: [],
        placements: [],
        eliminations: deduped,
        visual: {
          evidenceCells: clusterCells,
          resultCells: targetCells,
          links: links.slice(0, 18),
          candidateHighlights: [
            ...group0.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1, role: 'colorA' as const })),
            ...group1.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1, role: 'colorB' as const })),
            ...deduped.map((e) => ({ cell: e.cell, digit: e.digit, role: 'eliminate' as const })),
          ],
          walkthrough: [
            { label: '1. Color across digits', text: `Link 2-candidate squares and 2-spot houses into two opposing groups: blue vs. pink.` },
            { label: '2. Spot the trap', text: `An uncolored candidate in ${formatCellList(targetCells)} clashes with BOTH a blue candidate and a pink candidate.` },
            { label: '3. Remove extras', text: `Whichever color wins, those trapped candidates in ${formatCellList(targetCells)} can be removed.` },
          ],
        },
      };
    }

    for (const [bad, good] of [
      [group0, group1],
      [group1, group0],
    ] as Array<[number[], number[]]>) {
      for (let c = 0; c < 81; c++) {
        if (state.board[c] !== 0) continue;
        const digits = maskToDigits(state.cands[c]!);
        if (digits.length === 0) continue;
        const allBlocked = digits.every((d) => {
          const node = c * 9 + (d - 1);
          return !bad.includes(node) && bad.some((n) => nodesConflict(node, n));
        });
        if (allBlocked) {
          const elims = dedupeElims(bad.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1 })));
          const clusterCells = [...new Set([...good, ...bad].map((n) => Math.floor(n / 9)))];
          return {
            technique: 'medusa-3d',
            name: '3D Medusa',
            tier: 'diabolical',
            score: 460,
            nudge: `In this blue/pink cluster, one color wipes out every option in ${cellLabel(c)}.`,
            description: `3D Medusa: pink leaves ${cellLabel(c)} with no legal number, eliminating all ${elims.length} pink candidates.`,
            focusCells: [c, ...clusterCells].slice(0, 8),
            secondaryCells: [],
            placements: [],
            eliminations: elims,
            visual: {
              evidenceCells: [c, ...clusterCells].slice(0, 10),
              resultCells: [...new Set(elims.map((e) => e.cell))],
              links: links.slice(0, 18),
              candidateHighlights: [
                ...good.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1, role: 'colorA' as const })),
                ...bad.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1, role: 'colorB' as const })),
                ...elims.map((e) => ({ cell: e.cell, digit: e.digit, role: 'eliminate' as const })),
              ],
              walkthrough: [
                { label: '1. Color across digits', text: `Blue and pink represent two opposite truth sets across linked squares.` },
                { label: '2. Square wiped out', text: `Every option in ${cellLabel(c)} clashes with pink — so if pink were true, ${cellLabel(c)} would have nothing left!` },
                { label: '3. Remove pink', text: `Remove all ${elims.length} pink candidates.` },
              ],
            },
          };
        }
      }
    }
  }
  return null;
}

// ============================================================================
// TIER 7: FORCING CHAINS & NISHIO (Inhuman) — WITH REAL DEDUCTION TRACES
// ============================================================================

interface PropagationResult {
  contradiction: boolean;
  contradictionReason?: string;
  board: Uint8Array;
  cands: Uint16Array;
  trace: string[];
  placedOrder: Array<{ cell: number; digit: number }>;
}

function propagateAssumption(
  base: SolverBoardState,
  cell: number,
  digit: number,
  recordTrace = false
): PropagationResult {
  const board = new Uint8Array(base.board);
  const cands = new Uint16Array(base.cands);
  const trace: string[] = [];
  const placedOrder: Array<{ cell: number; digit: number }> = [];

  const place = (c: number, d: number, reason: string): { ok: boolean; fail?: string } => {
    if (board[c] !== 0) {
      return board[c] === d
        ? { ok: true }
        : { ok: false, fail: `${cellLabel(c)} would need both ${board[c]} and ${d}` };
    }
    const m = bit(d);
    if ((cands[c]! & m) === 0) {
      return { ok: false, fail: `${cellLabel(c)} can no longer take ${d}` };
    }
    board[c] = d;
    cands[c] = 0;
    if (recordTrace) {
      placedOrder.push({ cell: c, digit: d });
      if (trace.length < 7) trace.push(`${cellLabel(c)} = ${d} (${reason})`);
    }
    const peers = PEERS[c]!;
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i]!;
      if (board[p] === 0 && (cands[p]! & m) !== 0) {
        cands[p]! &= ~m;
        if (cands[p] === 0) {
          return { ok: false, fail: `${cellLabel(p)} runs out of candidates` };
        }
      }
    }
    return { ok: true };
  };

  const first = place(cell, digit, 'assumption');
  if (!first.ok) {
    return { contradiction: true, contradictionReason: first.fail, board, cands, trace, placedOrder };
  }

  let changed = true;
  let guard = 0;
  while (changed && guard < 120) {
    changed = false;
    guard++;

    for (let i = 0; i < 81; i++) {
      if (board[i] === 0) {
        const m = cands[i]!;
        if (m === 0) {
          return {
            contradiction: true,
            contradictionReason: `${cellLabel(i)} has no candidates left`,
            board,
            cands,
            trace,
            placedOrder,
          };
        }
        if (popcount(m) === 1) {
          const res = place(i, lowestDigit(m), 'only option');
          if (!res.ok) {
            return { contradiction: true, contradictionReason: res.fail, board, cands, trace, placedOrder };
          }
          changed = true;
        }
      }
    }

    for (const unit of ALL_UNITS) {
      let placedMask = 0;
      for (const c of unit.cells) {
        if (board[c] !== 0) placedMask |= bit(board[c]!);
      }
      for (let d = 1; d <= 9; d++) {
        const m = bit(d);
        if ((placedMask & m) !== 0) continue;
        let target = -1;
        let cnt = 0;
        for (const c of unit.cells) {
          if ((cands[c]! & m) !== 0) {
            target = c;
            cnt++;
            if (cnt > 1) break;
          }
        }
        if (cnt === 0) {
          return {
            contradiction: true,
            contradictionReason: `${unit.label} has nowhere left for ${d}`,
            board,
            cands,
            trace,
            placedOrder,
          };
        }
        if (cnt === 1 && target !== -1) {
          const res = place(target, d, `only ${d} in ${unit.label}`);
          if (!res.ok) {
            return { contradiction: true, contradictionReason: res.fail, board, cands, trace, placedOrder };
          }
          changed = true;
        }
      }
    }

    if (!changed) {
      for (let b = 0; b < 9; b++) {
        for (let d = 1; d <= 9; d++) {
          const m = bit(d);
          let rSeen = -1;
          let sameR = true;
          let cSeen = -1;
          let sameC = true;
          let cnt = 0;
          for (const c of BOXES[b]!) {
            if ((cands[c]! & m) !== 0) {
              cnt++;
              if (rSeen === -1) rSeen = ROW_OF[c]!;
              else if (ROW_OF[c] !== rSeen) sameR = false;
              if (cSeen === -1) cSeen = COL_OF[c]!;
              else if (COL_OF[c] !== cSeen) sameC = false;
            }
          }
          if (cnt >= 2 && cnt <= 3) {
            if (sameR && rSeen !== -1) {
              for (const c of ROWS[rSeen]!) {
                if (BOX_OF[c] !== b && (cands[c]! & m) !== 0) {
                  cands[c]! &= ~m;
                  if (cands[c] === 0) {
                    return {
                      contradiction: true,
                      contradictionReason: `${cellLabel(c)} loses its last candidate after Box ${b + 1} locks ${d}`,
                      board,
                      cands,
                      trace,
                      placedOrder,
                    };
                  }
                  changed = true;
                }
              }
            }
            if (sameC && cSeen !== -1) {
              for (const c of COLS[cSeen]!) {
                if (BOX_OF[c] !== b && (cands[c]! & m) !== 0) {
                  cands[c]! &= ~m;
                  if (cands[c] === 0) {
                    return {
                      contradiction: true,
                      contradictionReason: `${cellLabel(c)} loses its last candidate after Box ${b + 1} locks ${d}`,
                      board,
                      cands,
                      trace,
                      placedOrder,
                    };
                  }
                  changed = true;
                }
              }
            }
          }
        }
      }
    }
  }

  return { contradiction: false, board, cands, trace, placedOrder };
}

function findForcingChain(state: SolverBoardState): SolveStep | null {
  const cellsBySize: number[] = [];
  for (let sz = 2; sz <= 3; sz++) {
    for (let i = 0; i < 81; i++) {
      if (state.board[i] === 0 && popcount(state.cands[i]!) === sz) {
        cellsBySize.push(i);
      }
    }
  }

  for (const cell of cellsBySize) {
    const digits = maskToDigits(state.cands[cell]!);
    const branches: Array<{ digit: number; res: PropagationResult }> = [];

    for (const d of digits) {
      const quick = propagateAssumption(state, cell, d, false);
      if (quick.contradiction) {
        const traced = propagateAssumption(state, cell, d, true);
        const chainNodes = traced.placedOrder.slice(0, 6);
        const links: VisualLink[] = [];
        for (let k = 0; k < chainNodes.length - 1; k++) {
          links.push({ fromCell: chainNodes[k]!.cell, toCell: chainNodes[k + 1]!.cell, kind: 'wing' });
        }
        const summaryChain = traced.trace.slice(0, 4).join(' → ');
        const reason = traced.contradictionReason ?? 'a house runs out of spots';
        return {
          technique: 'forcing-chain',
          name: 'Forcing Chain',
          tier: 'inhuman',
          score: 600,
          nudge: `Try assuming ${cellLabel(cell)} = ${d} and follow the forced singles.`,
          description: `Assuming ${cellLabel(cell)} = ${d} leads to a contradiction (${reason}), so remove ${d} from ${cellLabel(cell)}.`,
          focusCells: [cell],
          secondaryCells: chainNodes.slice(1).map((n) => n.cell),
          digit: d,
          placements: [],
          eliminations: [{ cell, digit: d }],
          visual: {
            evidenceCells: [cell],
            supportCells: chainNodes.slice(1).map((n) => n.cell),
            resultCells: [cell],
            links,
            forcingTrace: [...traced.trace, `Contradiction: ${reason}`],
            candidateHighlights: [
              ...digits.filter((x) => x !== d).map((x) => ({ cell, digit: x, role: 'primary' as const })),
              { cell, digit: d, role: 'secondary' },
              { cell, digit: d, role: 'eliminate' },
              ...chainNodes.slice(1).map((n) => ({ cell: n.cell, digit: n.digit, role: 'colorA' as const })),
            ],
            walkthrough: [
              { label: '1. Test one choice', text: `Try putting ${d} in ${cellLabel(cell)} and follow the forced singles.` },
              { label: '2. Follow the chain', text: `${summaryChain} → dead end: ${reason}.` },
              { label: '3. Rule it out', text: `Because ${cellLabel(cell)} = ${d} breaks the board, remove ${d} from ${cellLabel(cell)}.` },
            ],
          },
        };
      }
      branches.push({ digit: d, res: quick });
    }

    for (let target = 0; target < 81; target++) {
      if (state.board[target] !== 0) continue;
      const d0 = branches[0]!.res.board[target]!;
      if (d0 !== 0 && branches.every((b) => b.res.board[target] === d0)) {
        const tracedBranches = digits.map((d) => propagateAssumption(state, cell, d, true));
        const traceSummary = tracedBranches.map(
          (tb, idx) => `If ${cellLabel(cell)} = ${digits[idx]}: ${tb.trace.slice(1, 3).join(' → ')} → ${cellLabel(target)} = ${d0}`
        );
        return {
          technique: 'forcing-chain',
          name: 'Cell Forcing Chain',
          tier: 'inhuman',
          score: 620,
          nudge: `Test each option in ${cellLabel(cell)} ({${digits.join(',')}}) — they all force the same square.`,
          description: `Every choice in ${cellLabel(cell)} ({${digits.join(',')}}) forces ${cellLabel(target)} = ${d0}.`,
          focusCells: [cell],
          secondaryCells: [],
          digit: d0,
          placements: [{ cell: target, digit: d0 }],
          eliminations: [],
          visual: {
            evidenceCells: [cell],
            resultCells: [target],
            links: [{ fromCell: cell, toCell: target, kind: 'wing', digit: d0 }],
            forcingTrace: traceSummary,
            candidateHighlights: [
              ...digits.map((d) => ({ cell, digit: d, role: 'secondary' as const })),
              { cell: target, digit: d0, role: 'place' },
            ],
            walkthrough: [
              { label: '1. Split on one square', text: `${cellLabel(cell)} can only be ${digits.join(' or ')}.` },
              { label: '2. Both paths agree', text: `${traceSummary[0]}. Every branch forces ${cellLabel(target)} = ${d0}.` },
              { label: '3. Place the number', text: `No matter what ${cellLabel(cell)} is, ${cellLabel(target)} must be ${d0}.` },
            ],
          },
        };
      }
    }

    const commonElims: CellDigit[] = [];
    for (let target = 0; target < 81; target++) {
      if (state.board[target] !== 0 || target === cell) continue;
      const baseMask = state.cands[target]!;
      let survivingUnion = 0;
      for (const b of branches) {
        if (b.res.board[target] !== 0) {
          survivingUnion |= bit(b.res.board[target]!);
        } else {
          survivingUnion |= b.res.cands[target]!;
        }
      }
      const removed = baseMask & ~survivingUnion;
      if (removed !== 0) {
        for (const d of maskToDigits(removed)) {
          commonElims.push({ cell: target, digit: d });
        }
      }
    }
    if (commonElims.length > 0) {
      const targetCells = [...new Set(commonElims.map((e) => e.cell))];
      const firstElim = commonElims[0]!;
      const tracedBranches = digits.map((d) => propagateAssumption(state, cell, d, true));
      const traceSummary = tracedBranches.map((tb, idx) => {
        const steps = tb.trace.slice(1, 3).join(' → ');
        return `If ${cellLabel(cell)} = ${digits[idx]}: ${steps ? `${steps} → ` : ''}rules out ${firstElim.digit} in ${cellLabel(firstElim.cell)}`;
      });
      return {
        technique: 'forcing-chain',
        name: 'Cell Forcing Chain',
        tier: 'inhuman',
        score: 620,
        nudge: `Every option in ${cellLabel(cell)} ({${digits.join(',')}}) rules out the same note downstream.`,
        description: `Every choice in ${cellLabel(cell)} ({${digits.join(',')}}) eliminates candidates in ${formatCellList(targetCells)}.`,
        focusCells: [cell],
        secondaryCells: [],
        placements: [],
        eliminations: commonElims,
        visual: {
          evidenceCells: [cell],
          resultCells: targetCells,
          links: targetCells.slice(0, 4).map((t) => ({ fromCell: cell, toCell: t, kind: 'wing' as const })),
          forcingTrace: traceSummary,
          candidateHighlights: [
            ...digits.map((d) => ({ cell, digit: d, role: 'primary' as const })),
            ...commonElims.map((e) => ({ cell: e.cell, digit: e.digit, role: 'eliminate' as const })),
          ],
          walkthrough: [
            { label: '1. Split on ' + cellLabel(cell), text: `Follow singles from each choice in ${cellLabel(cell)} ({${digits.join(',')}}).` },
            { label: '2. Common fallout', text: `${traceSummary[0]}. Every path eliminates the same candidate(s) in ${formatCellList(targetCells)}.` },
            { label: '3. Remove extras', text: `Remove those ruled-out candidates from ${formatCellList(targetCells)}.` },
          ],
        },
      };
    }
  }

  for (const unit of ALL_UNITS) {
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const cells = unit.cells.filter((c) => (state.cands[c]! & m) !== 0);
      if (cells.length !== 2) continue;

      const r0 = propagateAssumption(state, cells[0]!, d, false);
      if (r0.contradiction) {
        const traced = propagateAssumption(state, cells[0]!, d, true);
        const reason = traced.contradictionReason ?? 'contradiction';
        return {
          technique: 'forcing-chain',
          name: 'Unit Forcing Chain',
          tier: 'inhuman',
          score: 640,
          nudge: `In ${unit.label}, try putting ${d} in ${cellLabel(cells[0]!)} — it hits a dead end.`,
          description: `Putting ${d} in ${cellLabel(cells[0]!)} causes a contradiction (${reason}), so ${cellLabel(cells[1]!)} must be ${d}.`,
          focusCells: [cells[0]!, cells[1]!],
          secondaryCells: [],
          digit: d,
          placements: [{ cell: cells[1]!, digit: d }],
          eliminations: [],
          visual: {
            evidenceCells: [cells[0]!, cells[1]!],
            resultCells: [cells[1]!],
            links: [{ fromCell: cells[0]!, toCell: cells[1]!, kind: 'strong', digit: d }],
            forcingTrace: [...traced.trace, `Contradiction: ${reason}`],
            candidateHighlights: [
              { cell: cells[0]!, digit: d, role: 'secondary' },
              { cell: cells[0]!, digit: d, role: 'eliminate' },
              { cell: cells[1]!, digit: d, role: 'place' },
            ],
            walkthrough: [
              { label: '1. Only two spots', text: `In ${unit.label}, ${d} can only go in ${cellLabel(cells[0]!)} or ${cellLabel(cells[1]!)}.` },
              { label: '2. Follow the dead end', text: `Putting ${d} in ${cellLabel(cells[0]!)} leads to: ${reason}.` },
              { label: '3. Place ' + d, text: `Therefore ${cellLabel(cells[1]!)} must be ${d}.` },
            ],
          },
        };
      }
      const r1 = propagateAssumption(state, cells[1]!, d, false);
      if (r1.contradiction) {
        const traced = propagateAssumption(state, cells[1]!, d, true);
        const reason = traced.contradictionReason ?? 'contradiction';
        return {
          technique: 'forcing-chain',
          name: 'Unit Forcing Chain',
          tier: 'inhuman',
          score: 640,
          nudge: `In ${unit.label}, try putting ${d} in ${cellLabel(cells[1]!)} — it hits a dead end.`,
          description: `Putting ${d} in ${cellLabel(cells[1]!)} causes a contradiction (${reason}), so ${cellLabel(cells[0]!)} must be ${d}.`,
          focusCells: [cells[0]!, cells[1]!],
          secondaryCells: [],
          digit: d,
          placements: [{ cell: cells[0]!, digit: d }],
          eliminations: [],
          visual: {
            evidenceCells: [cells[0]!, cells[1]!],
            resultCells: [cells[0]!],
            links: [{ fromCell: cells[1]!, toCell: cells[0]!, kind: 'strong', digit: d }],
            forcingTrace: [...traced.trace, `Contradiction: ${reason}`],
            candidateHighlights: [
              { cell: cells[1]!, digit: d, role: 'secondary' },
              { cell: cells[1]!, digit: d, role: 'eliminate' },
              { cell: cells[0]!, digit: d, role: 'place' },
            ],
            walkthrough: [
              { label: '1. Only two spots', text: `In ${unit.label}, ${d} can only go in ${cellLabel(cells[0]!)} or ${cellLabel(cells[1]!)}.` },
              { label: '2. Follow the dead end', text: `Putting ${d} in ${cellLabel(cells[1]!)} leads to: ${reason}.` },
              { label: '3. Place ' + d, text: `Therefore ${cellLabel(cells[0]!)} must be ${d}.` },
            ],
          },
        };
      }

      for (let target = 0; target < 81; target++) {
        if (state.board[target] !== 0) continue;
        if (r0.board[target] !== 0 && r0.board[target] === r1.board[target]) {
          const val = r0.board[target]!;
          const t0 = propagateAssumption(state, cells[0]!, d, true);
          const t1 = propagateAssumption(state, cells[1]!, d, true);
          const traceSummary = [
            `If ${cellLabel(cells[0]!)} = ${d}: ${t0.trace.slice(1, 3).join(' → ')} → ${cellLabel(target)} = ${val}`,
            `If ${cellLabel(cells[1]!)} = ${d}: ${t1.trace.slice(1, 3).join(' → ')} → ${cellLabel(target)} = ${val}`,
          ];
          return {
            technique: 'forcing-chain',
            name: 'Unit Forcing Chain',
            tier: 'inhuman',
            score: 640,
            nudge: `Both spots for ${d} in ${unit.label} force the same value in ${cellLabel(target)}.`,
            description: `Both spots for ${d} in ${unit.label} (${cellLabel(cells[0]!)}, ${cellLabel(cells[1]!)}) force ${cellLabel(target)} = ${val}.`,
            focusCells: [cells[0]!, cells[1]!],
            secondaryCells: [],
            digit: val,
            placements: [{ cell: target, digit: val }],
            eliminations: [],
            visual: {
              evidenceCells: [cells[0]!, cells[1]!],
              resultCells: [target],
              links: [
                { fromCell: cells[0]!, toCell: target, kind: 'wing', digit: d },
                { fromCell: cells[1]!, toCell: target, kind: 'wing', digit: d },
              ],
              forcingTrace: traceSummary,
              candidateHighlights: [
                { cell: cells[0]!, digit: d, role: 'secondary' },
                { cell: cells[1]!, digit: d, role: 'secondary' },
                { cell: target, digit: val, role: 'place' },
              ],
              walkthrough: [
                { label: '1. Only two spots', text: `In ${unit.label}, ${d} must go in ${cellLabel(cells[0]!)} or ${cellLabel(cells[1]!)}.` },
                { label: '2. Both paths agree', text: `Either choice independently forces ${cellLabel(target)} = ${val}.` },
                { label: '3. Place ' + val, text: `${cellLabel(target)} must be ${val}.` },
              ],
            },
          };
        }
      }
    }
  }

  return null;
}

// ============================================================================
// ORDERED STEP FINDER & GRADER
// ============================================================================

export interface FindStepOptions {
  allowForcingChains?: boolean;
  assumeUnique?: boolean;
}

export function findNextStep(
  state: SolverBoardState,
  options: FindStepOptions = {}
): SolveStep | null {
  const { allowForcingChains = true, assumeUnique = true } = options;

  let step = findFullHouse(state);
  if (step) return step;
  step = findHiddenSingle(state);
  if (step) return step;
  step = findNakedSingle(state);
  if (step) return step;

  step = findLockedCandidatesPointing(state);
  if (step) return step;
  step = findLockedCandidatesClaiming(state);
  if (step) return step;
  step = findNakedSubset(state, 2);
  if (step) return step;
  step = findHiddenSubset(state, 2);
  if (step) return step;

  step = findNakedSubset(state, 3);
  if (step) return step;
  step = findHiddenSubset(state, 3);
  if (step) return step;
  step = findNakedSubset(state, 4);
  if (step) return step;
  step = findHiddenSubset(state, 4);
  if (step) return step;

  step = findBasicFish(state, 2);
  if (step) return step;
  step = findSkyscraper(state);
  if (step) return step;
  step = findTwoStringKite(state);
  if (step) return step;
  step = findEmptyRectangle(state);
  if (step) return step;

  step = findXYWing(state);
  if (step) return step;
  step = findXYZWing(state);
  if (step) return step;
  step = findWWing(state);
  if (step) return step;
  if (assumeUnique) {
    step = findUniqueRectangleType1(state);
    if (step) return step;
    step = findBugPlusOne(state);
    if (step) return step;
  }
  step = findBasicFish(state, 3);
  if (step) return step;

  step = findSimpleColoring(state);
  if (step) return step;
  step = findBasicFish(state, 4);
  if (step) return step;
  step = findXChain(state);
  if (step) return step;
  step = findXYChain(state);
  if (step) return step;
  step = findMedusa3D(state);
  if (step) return step;

  if (allowForcingChains) {
    step = findForcingChain(state);
    if (step) return step;
  }

  return null;
}

export function isSolvedBoard(board: Uint8Array): boolean {
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0) return false;
  }
  return true;
}

function scoreToTier(maxScore: number, unsolvedAfterAllLogic: boolean): DifficultyTier {
  if (unsolvedAfterAllLogic || maxScore >= 500) return 'inhuman';
  if (maxScore >= 300) return 'diabolical';
  if (maxScore >= 200) return 'extreme';
  if (maxScore >= 140) return 'expert';
  if (maxScore >= 80) return 'hard';
  if (maxScore >= 40) return 'medium';
  return 'easy';
}

function estimateSE(maxScore: number, totalScore: number, unsolvedAfterAllLogic: boolean): number {
  if (unsolvedAfterAllLogic) return 9.2;
  let base: number;
  if (maxScore <= 10) base = 1.1;
  else if (maxScore <= 14) base = 1.4;
  else if (maxScore <= 50) base = 2.0;
  else if (maxScore <= 60) base = 2.3;
  else if (maxScore <= 70) base = 2.6;
  else if (maxScore <= 85) base = 2.9;
  else if (maxScore <= 100) base = 3.1;
  else if (maxScore <= 135) base = 3.4;
  else if (maxScore <= 145) base = 3.6;
  else if (maxScore <= 160) base = 4.0;
  else if (maxScore <= 170) base = 4.1;
  else if (maxScore <= 185) base = 4.3;
  else if (maxScore <= 210) base = 4.5;
  else if (maxScore <= 230) base = 4.8;
  else if (maxScore <= 245) base = 5.0;
  else if (maxScore <= 260) base = 5.2;
  else if (maxScore <= 275) base = 5.5;
  else if (maxScore <= 320) base = 6.0;
  else if (maxScore <= 350) base = 6.3;
  else if (maxScore <= 380) base = 6.6;
  else if (maxScore <= 420) base = 7.0;
  else if (maxScore <= 460) base = 7.3;
  else base = 8.1;

  const bonus = Math.min(0.4, Math.floor(totalScore / 1200) * 0.1);
  return Math.round((base + bonus) * 10) / 10;
}

export interface GradeOptions {
  allowForcingChains?: boolean;
  verifyUniqueness?: boolean;
}

export function gradePuzzle(board: Uint8Array, options: GradeOptions = {}): GradeResult {
  const { allowForcingChains = true, verifyUniqueness = true } = options;

  let clueCount = 0;
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) clueCount++;
  }

  const unique = verifyUniqueness ? countSolutions(board, 2) === 1 : true;
  if (!unique) {
    return {
      solved: false,
      unique: false,
      tier: 'easy',
      hardestTechnique: 'full-house',
      hardestTechniqueName: 'Invalid (non-unique)',
      maxStepScore: 0,
      totalScore: 0,
      seEstimate: 0,
      clueCount,
      techniqueCounts: {},
      stepsCount: 0,
    };
  }

  const state = createSolverState(board);
  let maxStepScore = 0;
  let totalScore = 0;
  let hardestTechnique: TechniqueId = 'full-house';
  let hardestTechniqueName = 'Last Open Cell';
  const techniqueCounts: Partial<Record<TechniqueId, number>> = {};
  let stepsCount = 0;

  while (!isSolvedBoard(state.board)) {
    const step = findNextStep(state, { allowForcingChains, assumeUnique: true });
    if (!step) break;
    applyStep(state, step);
    stepsCount++;
    totalScore += step.score;
    techniqueCounts[step.technique] = (techniqueCounts[step.technique] ?? 0) + 1;
    if (step.score > maxStepScore) {
      maxStepScore = step.score;
      hardestTechnique = step.technique;
      hardestTechniqueName = step.name;
    }
    if (stepsCount > 500) break;
  }

  const solved = isSolvedBoard(state.board);
  const unsolvedAfterAllLogic = !solved && allowForcingChains;

  if (unsolvedAfterAllLogic) {
    hardestTechnique = 'nightmare';
    hardestTechniqueName = 'Deep Forcing / Nightmare';
    maxStepScore = Math.max(maxStepScore, 900);
  }

  const tier = scoreToTier(maxStepScore, unsolvedAfterAllLogic);
  const seEstimate = estimateSE(maxStepScore, totalScore, unsolvedAfterAllLogic);

  return {
    solved,
    unique: true,
    tier,
    hardestTechnique,
    hardestTechniqueName,
    maxStepScore,
    totalScore,
    seEstimate,
    clueCount,
    techniqueCounts,
    stepsCount,
  };
}
