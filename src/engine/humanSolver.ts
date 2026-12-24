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
import type { CellDigit, DifficultyTier, GradeResult, SolveStep, TechniqueId } from './types';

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
          name: 'Full House',
          tier: 'easy',
          score: 4,
          description: `${cellLabel(emptyCell)} is the last open cell in ${unit.label}, so it must be ${d}.`,
          focusCells: [emptyCell],
          secondaryCells: unit.cells.filter((x) => x !== emptyCell),
          digit: d,
          placements: [{ cell: emptyCell, digit: d }],
          eliminations: [],
        };
      }
    }
  }
  return null;
}

function findHiddenSingle(state: SolverBoardState): SolveStep | null {
  // Check boxes first (most natural human scan), then rows and columns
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
          description: `${d} can only go in ${cellLabel(target)} within ${unit.label}.`,
          focusCells: [target],
          secondaryCells: unit.cells.filter((x) => x !== target && state.board[x] === 0),
          digit: d,
          placements: [{ cell: target, digit: d }],
          eliminations: [],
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
        description: `${cellLabel(i)} has only one remaining candidate: ${d}.`,
        focusCells: [i],
        secondaryCells: [],
        digit: d,
        placements: [{ cell: i, digit: d }],
        eliminations: [],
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
          return {
            technique: 'pointing',
            name: 'Locked Candidates (Pointing)',
            tier: 'medium',
            score: 50,
            description: `In Box ${b + 1}, all candidates for ${d} lie on Row ${firstRow + 1} (${formatCellList(positions)}), removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: positions,
            secondaryCells: elims.map((e) => e.cell),
            digit: d,
            placements: [],
            eliminations: elims,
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
          return {
            technique: 'pointing',
            name: 'Locked Candidates (Pointing)',
            tier: 'medium',
            score: 50,
            description: `In Box ${b + 1}, all candidates for ${d} lie on Col ${firstCol + 1} (${formatCellList(positions)}), removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: positions,
            secondaryCells: elims.map((e) => e.cell),
            digit: d,
            placements: [],
            eliminations: elims,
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
          return {
            technique: 'claiming',
            name: 'Locked Candidates (Claiming)',
            tier: 'medium',
            score: 50,
            description: `In ${unit.label}, ${d} is locked inside Box ${box + 1} (${formatCellList(positions)}), removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: positions,
            secondaryCells: elims.map((e) => e.cell),
            digit: d,
            placements: [],
            eliminations: elims,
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
          const digitsStr = maskToDigits(unionMask).join(', ');
          return {
            technique: info.id,
            name: info.name,
            tier: info.tier,
            score: info.score,
            description: `${formatCellList(chosen)} in ${unit.label} form a ${info.name} on {${digitsStr}}, removing them from ${formatCellList([...new Set(elims.map((e) => e.cell))])}.`,
            focusCells: [...chosen],
            secondaryCells: [...new Set(elims.map((e) => e.cell))],
            placements: [],
            eliminations: elims,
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
    // Digit -> bitmask of cell positions 0..8 inside unit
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
        for (let idx = 0; idx < 9; idx++) {
          if ((unionPos & (1 << idx)) === 0) continue;
          const cell = unit.cells[idx]!;
          cells.push(cell);
          const extra = state.cands[cell]! & ~digitMask;
          if (extra !== 0) {
            for (const d of maskToDigits(extra)) {
              elims.push({ cell, digit: d });
            }
          }
        }
        if (elims.length > 0) {
          return {
            technique: info.id,
            name: info.name,
            tier: info.tier,
            score: info.score,
            description: `Digits {${chosenDigits.join(', ')}} in ${unit.label} can only appear in ${formatCellList(cells)}, clearing other candidates from those cells.`,
            focusCells: cells,
            secondaryCells: [],
            placements: [],
            eliminations: elims,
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

          for (let k = 0; k < 9; k++) {
            if ((unionCover & (1 << k)) === 0) continue;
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
            const baseLabel = byRow ? 'Rows' : 'Cols';
            const coverLabel = byRow ? 'Cols' : 'Rows';
            const baseNums = chosen.map((x) => x + 1).join(', ');
            const coverNums = maskToDigits(unionCover).join(', ');
            return {
              technique: info.id,
              name: info.name,
              tier: info.tier,
              score: info.score,
              description: `${info.name} on ${d} in ${baseLabel} ${baseNums} (${coverLabel} ${coverNums}) eliminates ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells,
              secondaryCells: elims.map((e) => e.cell),
              digit: d,
              placements: [],
              eliminations: elims,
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
// TIER 4: SINGLE-DIGIT WINGS (Expert) — Skyscraper, 2-String Kite, Empty Rectangle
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

          // Match exactly one aligned base endpoint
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
            return {
              technique: 'skyscraper',
              name: 'Skyscraper',
              tier: 'expert',
              score: 160,
              description: `Skyscraper on ${d} with base ${cellLabel(base1)}–${cellLabel(base2)} and roof ${cellLabel(roof1)} & ${cellLabel(roof2)} eliminates ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells: [roof1, roof2],
              secondaryCells: [base1, base2],
              digit: d,
              placements: [],
              eliminations: elims,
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
          // At least one of freeR or freeC must be d
          const elims: CellDigit[] = [];
          for (let cell = 0; cell < 81; cell++) {
            if (cell === inBoxR || cell === inBoxC || cell === freeR || cell === freeC) continue;
            if ((state.cands[cell]! & m) !== 0 && sees(cell, freeR) && sees(cell, freeC)) {
              elims.push({ cell, digit: d });
            }
          }
          if (elims.length > 0) {
            return {
              technique: 'two-string-kite',
              name: '2-String Kite',
              tier: 'expert',
              score: 170,
              description: `2-String Kite on ${d} linked in Box ${BOX_OF[inBoxR]! + 1} (${cellLabel(inBoxR)}, ${cellLabel(inBoxC)}) with ends ${cellLabel(freeR)} & ${cellLabel(freeC)} removes ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells: [freeR, freeC],
              secondaryCells: [inBoxR, inBoxC],
              digit: d,
              placements: [],
              eliminations: elims,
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

    // Precompute conjugate pairs in rows & cols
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
          // Every candidate in box b must lie in erRow OR erCol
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

          // Pair with strong link in a column outside box b
          for (const link of colLinks) {
            if (link.c >= bc0 && link.c < bc0 + 3) continue;
            let otherRow = -1;
            if (link.r1 === erRow && (link.r2 < br0 || link.r2 >= br0 + 3)) otherRow = link.r2;
            else if (link.r2 === erRow && (link.r1 < br0 || link.r1 >= br0 + 3)) otherRow = link.r1;
            if (otherRow === -1) continue;

            const target = otherRow * 9 + erCol;
            if ((state.cands[target]! & m) !== 0) {
              return {
                technique: 'empty-rectangle',
                name: 'Empty Rectangle',
                tier: 'expert',
                score: 185,
                description: `Empty Rectangle on ${d} in Box ${b + 1} paired with Col ${link.c + 1} (${cellLabel(link.r1 * 9 + link.c)}, ${cellLabel(link.r2 * 9 + link.c)}) eliminates ${d} from ${cellLabel(target)}.`,
                focusCells: [target, link.r1 * 9 + link.c, link.r2 * 9 + link.c],
                secondaryCells: bCells,
                digit: d,
                placements: [],
                eliminations: [{ cell: target, digit: d }],
              };
            }
          }

          // Pair with strong link in a row outside box b
          for (const link of rowLinks) {
            if (link.r >= br0 && link.r < br0 + 3) continue;
            let otherCol = -1;
            if (link.c1 === erCol && (link.c2 < bc0 || link.c2 >= bc0 + 3)) otherCol = link.c2;
            else if (link.c2 === erCol && (link.c1 < bc0 || link.c1 >= bc0 + 3)) otherCol = link.c1;
            if (otherCol === -1) continue;

            const target = erRow * 9 + otherCol;
            if ((state.cands[target]! & m) !== 0) {
              return {
                technique: 'empty-rectangle',
                name: 'Empty Rectangle',
                tier: 'expert',
                score: 185,
                description: `Empty Rectangle on ${d} in Box ${b + 1} paired with Row ${link.r + 1} (${cellLabel(link.r * 9 + link.c1)}, ${cellLabel(link.r * 9 + link.c2)}) eliminates ${d} from ${cellLabel(target)}.`,
                focusCells: [target, link.r * 9 + link.c1, link.r * 9 + link.c2],
                secondaryCells: bCells,
                digit: d,
                placements: [],
                eliminations: [{ cell: target, digit: d }],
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
            description: `XY-Wing pivot ${cellLabel(pivot)} (${a},${b}) with pincers ${cellLabel(p1.cell)} (${a},${cDigit}) & ${cellLabel(p2.cell)} (${b},${cDigit}) eliminates ${cDigit} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: [pivot, p1.cell, p2.cell],
            secondaryCells: elims.map((e) => e.cell),
            digit: cDigit,
            placements: [],
            eliminations: elims,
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
          return {
            technique: 'xyz-wing',
            name: 'XYZ-Wing',
            tier: 'extreme',
            score: 230,
            description: `XYZ-Wing pivot ${cellLabel(pivot)} (${maskToDigits(pMask).join(',')}) with ${cellLabel(p1)} & ${cellLabel(p2)} removes ${z} from ${formatCellList(elims.map((e) => e.cell))}.`,
            focusCells: [pivot, p1, p2],
            secondaryCells: elims.map((e) => e.cell),
            digit: z,
            placements: [],
            eliminations: elims,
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

  // Precompute all strong links per digit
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
      if (sees(u, v)) continue; // Naked pair territory

      const [d1, d2] = maskToDigits(state.cands[u]!) as [number, number];

      for (const [linkDigit, elimDigit] of [
        [d1, d2],
        [d2, d1],
      ] as Array<[number, number]>) {
        const bitElim = bit(elimDigit);
        // Check if any cells see both u and v and contain elimDigit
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
          if ((sees(u, s1) && sees(v, s2)) || (sees(u, s2) && sees(v, s1))) {
            return {
              technique: 'w-wing',
              name: 'W-Wing',
              tier: 'extreme',
              score: 245,
              description: `W-Wing on {${d1},${d2}} at ${cellLabel(u)} & ${cellLabel(v)} linked by strong ${linkDigit} pair (${cellLabel(s1)}–${cellLabel(s2)}) removes ${elimDigit} from ${formatCellList(elims.map((e) => e.cell))}.`,
              focusCells: [u, v],
              secondaryCells: [s1, s2],
              digit: elimDigit,
              placements: [],
              eliminations: elims,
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
          // Must span exact 2 boxes
          const boxes = new Set(corners.map((x) => BOX_OF[x]!));
          if (boxes.size !== 2) continue;
          if (corners.some((x) => state.board[x] !== 0)) continue;

          // Count exact matching bivalue corners
          const bvs = corners.filter((x) => popcount(state.cands[x]!) === 2);
          if (bvs.length !== 3) continue;
          const pairMask = state.cands[bvs[0]!]!;
          if (state.cands[bvs[1]!] !== pairMask || state.cands[bvs[2]!] !== pairMask) continue;

          const roof = corners.find((x) => !bvs.includes(x))!;
          const roofMask = state.cands[roof]!;
          if ((roofMask & pairMask) === pairMask && roofMask !== pairMask) {
            const [a, b] = maskToDigits(pairMask) as [number, number];
            return {
              technique: 'unique-rectangle',
              name: 'Unique Rectangle (Type 1)',
              tier: 'extreme',
              score: 255,
              description: `Unique Rectangle on {${a},${b}} across ${formatCellList(corners)} forces ${cellLabel(roof)} to avoid {${a},${b}} to keep a unique solution.`,
              focusCells: [roof],
              secondaryCells: bvs,
              placements: [],
              eliminations: [
                { cell: roof, digit: a },
                { cell: roof, digit: b },
              ],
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
    description: `All other open cells are bivalue; ${cellLabel(triCell)} must be ${targetDigit} to avoid a deadly Bivalue Universal Grave.`,
    focusCells: [triCell],
    secondaryCells: [],
    digit: targetDigit,
    placements: [{ cell: triCell, digit: targetDigit }],
    eliminations: [],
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

      while (queue.length > 0) {
        const u = queue.shift()!;
        const cu = color.get(u)!;
        const nextC: 0 | 1 = cu === 0 ? 1 : 0;
        for (const v of adj.get(u) ?? []) {
          if (!color.has(v)) {
            color.set(v, nextC);
            visited.add(v);
            if (nextC === 0) group0.push(v);
            else group1.push(v);
            queue.push(v);
          }
        }
      }

      if (group0.length + group1.length < 3) continue;

      // Color Wrap: two nodes of same color see each other -> that color is false
      for (const [badGroup, otherGroup] of [
        [group0, group1],
        [group1, group0],
      ] as Array<[number[], number[]]>) {
        let conflict = false;
        for (let i = 0; i < badGroup.length && !conflict; i++) {
          for (let j = i + 1; j < badGroup.length; j++) {
            if (sees(badGroup[i]!, badGroup[j]!)) {
              conflict = true;
              break;
            }
          }
        }
        if (conflict) {
          return {
            technique: 'simple-coloring',
            name: 'Simple Coloring (Wrap)',
            tier: 'diabolical',
            score: 320,
            description: `Color Wrap on ${d}: two same-parity conjugate cells see each other, eliminating ${d} from ${formatCellList(badGroup)}.`,
            focusCells: badGroup,
            secondaryCells: otherGroup,
            digit: d,
            placements: [],
            eliminations: badGroup.map((cell) => ({ cell, digit: d })),
          };
        }
      }

      // Color Trap: uncolored cell sees both color 0 and color 1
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
          description: `Color Trap on ${d}: ${formatCellList(elims.map((e) => e.cell))} see both parity groups of a conjugate chain, eliminating ${d}.`,
          focusCells: [...group0, ...group1],
          secondaryCells: elims.map((e) => e.cell),
          digit: d,
          placements: [],
          eliminations: elims,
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

    // Collect candidate cells for weak links
    const candCells: number[] = [];
    for (let i = 0; i < 81; i++) {
      if ((state.cands[i]! & m) !== 0) candCells.push(i);
    }

    // For every start cell that has a strong link, trace alternating:
    // (u, OFF) --strong--> (v, ON) --weak--> (w, OFF) --strong--> ...
    for (const start of strongAdj.keys()) {
      // state key: cell * 2 + (isOn ? 1 : 0)
      const visited = new Uint8Array(162);
      const parent = new Int16Array(162).fill(-1);
      const depthArr = new Uint8Array(162);

      const startKey = start * 2; // OFF
      visited[startKey] = 1;
      const queue: number[] = [startKey];

      while (queue.length > 0) {
        const key = queue.shift()!;
        const depth = depthArr[key]!;
        if (depth >= 9) continue;

        const u = key >> 1;
        const isOn = (key & 1) === 1;

        if (!isOn) {
          // Follow strong links to ON
          const neighbors = strongAdj.get(u);
          if (!neighbors) continue;
          for (const v of neighbors) {
            const nextKey = v * 2 + 1;
            const nextDepth = depth + 1;

            // Check implication: start != d => v == d
            if (nextDepth >= 3) {
              if (v === start) {
                return {
                  technique: 'x-chain',
                  name: 'X-Chain',
                  tier: 'diabolical',
                  score: 380,
                  description: `X-Chain loop on ${d} proves ${cellLabel(start)} must be ${d}.`,
                  focusCells: [start],
                  secondaryCells: [],
                  digit: d,
                  placements: [{ cell: start, digit: d }],
                  eliminations: [],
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
                // Reconstruct chain for visual focus
                const chain: number[] = [v];
                let cur = key;
                while (cur !== -1) {
                  chain.push(cur >> 1);
                  cur = parent[cur]!;
                }
                chain.reverse();
                return {
                  technique: 'x-chain',
                  name: 'X-Chain',
                  tier: 'diabolical',
                  score: 380,
                  description: `X-Chain on ${d} (${cellLabel(start)} → … → ${cellLabel(v)}) proves one end holds ${d}, removing ${d} from ${formatCellList(elims.map((e) => e.cell))}.`,
                  focusCells: [start, v],
                  secondaryCells: [...new Set(chain)],
                  digit: d,
                  placements: [],
                  eliminations: elims,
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
          // Follow weak links (any peer with candidate d) to OFF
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
      // Assume start != targetDigit => start == forcedFirst
      // State key: cell * 10 + forcedDigit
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
            if (v === start) {
              return {
                technique: 'xy-chain',
                name: 'XY-Chain',
                tier: 'diabolical',
                score: 420,
                description: `XY-Chain contradiction forces ${cellLabel(start)} to be ${targetDigit}.`,
                focusCells: [start],
                secondaryCells: [],
                digit: targetDigit,
                placements: [{ cell: start, digit: targetDigit }],
                eliminations: [],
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
              const chain: number[] = [v];
              let cur = key;
              while (cur !== -1) {
                chain.push(Math.floor(cur / 10));
                cur = parent[cur]!;
              }
              chain.reverse();
              return {
                technique: 'xy-chain',
                name: 'XY-Chain',
                tier: 'diabolical',
                score: 420,
                description: `XY-Chain (${chain.length} cells, ${cellLabel(start)} → … → ${cellLabel(v)}) proves one end is ${targetDigit}, removing ${targetDigit} from ${formatCellList(elims.map((e) => e.cell))}.`,
                focusCells: [start, v],
                secondaryCells: [...new Set(chain)],
                digit: targetDigit,
                placements: [],
                eliminations: elims,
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
  // Node ID = cell * 9 + (digit - 1) in [0..728]
  const adj = new Map<number, Set<number>>();
  const addEdge = (a: number, b: number) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  // Bivalue cell strong links
  for (let c = 0; c < 81; c++) {
    if (popcount(state.cands[c]!) === 2) {
      const [d1, d2] = maskToDigits(state.cands[c]!) as [number, number];
      addEdge(c * 9 + (d1 - 1), c * 9 + (d2 - 1));
    }
  }

  // Unit conjugate pair strong links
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
          if (nextC === 0) group0.push(v);
          else group1.push(v);
          queue.push(v);
        }
      }
    }

    if (group0.length + group1.length < 4) continue;

    // Rule 1: Two same-color nodes conflict -> eliminate that entire color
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
        const elims = bad.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1 }));
        return {
          technique: 'medusa-3d',
          name: '3D Medusa Coloring',
          tier: 'diabolical',
          score: 460,
          description: `3D Medusa contradiction eliminates ${elims.length} candidates across the conflicting parity group.`,
          focusCells: [...new Set(elims.map((e) => e.cell))],
          secondaryCells: [...new Set(good.map((n) => Math.floor(n / 9)))],
          placements: [],
          eliminations: dedupeElims(elims),
        };
      }
    }

    // Rule 2 & 3: Uncolored candidate sees both color 0 and color 1 (via cell or peer)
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
      return {
        technique: 'medusa-3d',
        name: '3D Medusa Coloring',
        tier: 'diabolical',
        score: 460,
        description: `3D Medusa coloring eliminates candidates in ${formatCellList([...new Set(trapElims.map((e) => e.cell))])} that see both parities.`,
        focusCells: [...new Set(trapElims.map((e) => e.cell))],
        secondaryCells: [...new Set([...group0, ...group1].map((n) => Math.floor(n / 9)))],
        placements: [],
        eliminations: dedupeElims(trapElims),
      };
    }

    // Rule 4: Empty cell where ALL candidates conflict with color k -> color k is false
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
          const elims = bad.map((n) => ({ cell: Math.floor(n / 9), digit: (n % 9) + 1 }));
          return {
            technique: 'medusa-3d',
            name: '3D Medusa Coloring',
            tier: 'diabolical',
            score: 460,
            description: `3D Medusa: one parity empties ${cellLabel(c)}, eliminating ${elims.length} candidates from that parity.`,
            focusCells: [c, ...new Set(elims.map((e) => e.cell))].slice(0, 6),
            secondaryCells: [...new Set(good.map((n) => Math.floor(n / 9)))],
            placements: [],
            eliminations: dedupeElims(elims),
          };
        }
      }
    }
  }
  return null;
}

// ============================================================================
// TIER 7: FORCING CHAINS & NISHIO (Inhuman)
// ============================================================================

interface PropagationResult {
  contradiction: boolean;
  board: Uint8Array;
  cands: Uint16Array;
}

function propagateAssumption(
  base: SolverBoardState,
  cell: number,
  digit: number
): PropagationResult {
  const board = new Uint8Array(base.board);
  const cands = new Uint16Array(base.cands);

  const place = (c: number, d: number): boolean => {
    if (board[c] !== 0) return board[c] === d;
    const m = bit(d);
    if ((cands[c]! & m) === 0) return false;
    board[c] = d;
    cands[c] = 0;
    const peers = PEERS[c]!;
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i]!;
      if (board[p] === 0 && (cands[p]! & m) !== 0) {
        cands[p]! &= ~m;
        if (cands[p] === 0) return false;
      }
    }
    return true;
  };

  if (!place(cell, digit)) {
    return { contradiction: true, board, cands };
  }

  let changed = true;
  let guard = 0;
  while (changed && guard < 120) {
    changed = false;
    guard++;

    // Naked singles
    for (let i = 0; i < 81; i++) {
      if (board[i] === 0) {
        const m = cands[i]!;
        if (m === 0) return { contradiction: true, board, cands };
        if (popcount(m) === 1) {
          if (!place(i, lowestDigit(m))) return { contradiction: true, board, cands };
          changed = true;
        }
      }
    }

    // Hidden singles + unit contradiction check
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
        if (cnt === 0) return { contradiction: true, board, cands };
        if (cnt === 1 && target !== -1) {
          if (!place(target, d)) return { contradiction: true, board, cands };
          changed = true;
        }
      }
    }

    // Pointing locked candidates (fast boost for forcing chains)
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
                  if (cands[c] === 0) return { contradiction: true, board, cands };
                  changed = true;
                }
              }
            }
            if (sameC && cSeen !== -1) {
              for (const c of COLS[cSeen]!) {
                if (BOX_OF[c] !== b && (cands[c]! & m) !== 0) {
                  cands[c]! &= ~m;
                  if (cands[c] === 0) return { contradiction: true, board, cands };
                  changed = true;
                }
              }
            }
          }
        }
      }
    }
  }

  return { contradiction: false, board, cands };
}

function findForcingChain(state: SolverBoardState): SolveStep | null {
  // Prioritize bivalue cells first, then trivalue cells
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
      const res = propagateAssumption(state, cell, d);
      if (res.contradiction) {
        return {
          technique: 'forcing-chain',
          name: 'Forcing Chain (Contradiction)',
          tier: 'inhuman',
          score: 600,
          description: `Assuming ${cellLabel(cell)} = ${d} forces a contradiction via singles and intersections, eliminating ${d} from ${cellLabel(cell)}.`,
          focusCells: [cell],
          secondaryCells: [],
          digit: d,
          placements: [],
          eliminations: [{ cell, digit: d }],
        };
      }
      branches.push({ digit: d, res });
    }

    // Check for any cell forced to the EXACT same digit in every branch
    for (let target = 0; target < 81; target++) {
      if (state.board[target] !== 0) continue;
      const d0 = branches[0]!.res.board[target]!;
      if (d0 !== 0 && branches.every((b) => b.res.board[target] === d0)) {
        return {
          technique: 'forcing-chain',
          name: 'Cell Forcing Chain',
          tier: 'inhuman',
          score: 620,
          description: `Every candidate of ${cellLabel(cell)} (${digits.join(',')}) forces ${cellLabel(target)} = ${d0}.`,
          focusCells: [target, cell],
          secondaryCells: [],
          digit: d0,
          placements: [{ cell: target, digit: d0 }],
          eliminations: [],
        };
      }
    }

    // Check for any candidate eliminated in every branch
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
      return {
        technique: 'forcing-chain',
        name: 'Cell Forcing Chain',
        tier: 'inhuman',
        score: 620,
        description: `Every candidate of ${cellLabel(cell)} (${digits.join(',')}) eliminates candidates in ${formatCellList([...new Set(commonElims.map((e) => e.cell))])}.`,
        focusCells: [cell, ...new Set(commonElims.map((e) => e.cell))].slice(0, 5),
        secondaryCells: [],
        placements: [],
        eliminations: commonElims,
      };
    }
  }

  // Unit forcing chains on conjugate pairs (2-position digits in units)
  for (const unit of ALL_UNITS) {
    for (let d = 1; d <= 9; d++) {
      const m = bit(d);
      const cells = unit.cells.filter((c) => (state.cands[c]! & m) !== 0);
      if (cells.length !== 2) continue;

      const r0 = propagateAssumption(state, cells[0]!, d);
      if (r0.contradiction) {
        return {
          technique: 'forcing-chain',
          name: 'Unit Forcing Chain',
          tier: 'inhuman',
          score: 640,
          description: `Assuming ${cellLabel(cells[0]!)} = ${d} leads to contradiction; ${cellLabel(cells[1]!)} must be ${d}.`,
          focusCells: [cells[1]!, cells[0]!],
          secondaryCells: [],
          digit: d,
          placements: [{ cell: cells[1]!, digit: d }],
          eliminations: [],
        };
      }
      const r1 = propagateAssumption(state, cells[1]!, d);
      if (r1.contradiction) {
        return {
          technique: 'forcing-chain',
          name: 'Unit Forcing Chain',
          tier: 'inhuman',
          score: 640,
          description: `Assuming ${cellLabel(cells[1]!)} = ${d} leads to contradiction; ${cellLabel(cells[0]!)} must be ${d}.`,
          focusCells: [cells[0]!, cells[1]!],
          secondaryCells: [],
          digit: d,
          placements: [{ cell: cells[0]!, digit: d }],
          eliminations: [],
        };
      }

      for (let target = 0; target < 81; target++) {
        if (state.board[target] !== 0) continue;
        if (r0.board[target] !== 0 && r0.board[target] === r1.board[target]) {
          const val = r0.board[target]!;
          return {
            technique: 'forcing-chain',
            name: 'Unit Forcing Chain',
            tier: 'inhuman',
            score: 640,
            description: `Both placements of ${d} in ${unit.label} (${cellLabel(cells[0]!)}, ${cellLabel(cells[1]!)}) force ${cellLabel(target)} = ${val}.`,
            focusCells: [target, cells[0]!, cells[1]!],
            secondaryCells: [],
            digit: val,
            placements: [{ cell: target, digit: val }],
            eliminations: [],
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

  // Tier 1: Easy
  let step = findFullHouse(state);
  if (step) return step;
  step = findHiddenSingle(state);
  if (step) return step;
  step = findNakedSingle(state);
  if (step) return step;

  // Tier 2: Medium
  step = findLockedCandidatesPointing(state);
  if (step) return step;
  step = findLockedCandidatesClaiming(state);
  if (step) return step;
  step = findNakedSubset(state, 2);
  if (step) return step;
  step = findHiddenSubset(state, 2);
  if (step) return step;

  // Tier 3: Hard
  step = findNakedSubset(state, 3);
  if (step) return step;
  step = findHiddenSubset(state, 3);
  if (step) return step;
  step = findNakedSubset(state, 4);
  if (step) return step;
  step = findHiddenSubset(state, 4);
  if (step) return step;

  // Tier 4: Expert
  step = findBasicFish(state, 2);
  if (step) return step;
  step = findSkyscraper(state);
  if (step) return step;
  step = findTwoStringKite(state);
  if (step) return step;
  step = findEmptyRectangle(state);
  if (step) return step;

  // Tier 5: Extreme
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

  // Tier 6: Diabolical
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

  // Tier 7: Inhuman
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

  // Small bump based on cumulative density of advanced steps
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
  let hardestTechniqueName = 'Full House';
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
