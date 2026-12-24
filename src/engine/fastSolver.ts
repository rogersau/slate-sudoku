import { ALL_CANDIDATES, BOX_OF, COL_OF, PEERS, POPCOUNT, ROW_OF, bit } from './peers';

export function parsePuzzleString(input: string): Uint8Array | null {
  const cleaned = input.replace(/[^0-9.]/g, '');
  if (cleaned.length !== 81) return null;
  const board = new Uint8Array(81);
  for (let i = 0; i < 81; i++) {
    const ch = cleaned[i]!;
    board[i] = ch === '.' ? 0 : Number(ch);
  }
  return board;
}

export function formatPuzzleString(board: Uint8Array | number[]): string {
  let out = '';
  for (let i = 0; i < 81; i++) {
    out += String(board[i] ?? 0);
  }
  return out;
}

export function isValidInitialBoard(board: Uint8Array): boolean {
  const rowMask = new Uint16Array(9);
  const colMask = new Uint16Array(9);
  const boxMask = new Uint16Array(9);
  for (let i = 0; i < 81; i++) {
    const d = board[i]!;
    if (d === 0) continue;
    if (d < 1 || d > 9) return false;
    const b = bit(d);
    const r = ROW_OF[i]!;
    const c = COL_OF[i]!;
    const bx = BOX_OF[i]!;
    if ((rowMask[r]! & b) !== 0 || (colMask[c]! & b) !== 0 || (boxMask[bx]! & b) !== 0) {
      return false;
    }
    rowMask[r]! |= b;
    colMask[c]! |= b;
    boxMask[bx]! |= b;
  }
  return true;
}

interface SearchState {
  board: Uint8Array;
  rowMask: Uint16Array;
  colMask: Uint16Array;
  boxMask: Uint16Array;
  empties: number[];
}

function initSearchState(input: Uint8Array): SearchState | null {
  const board = new Uint8Array(input);
  const rowMask = new Uint16Array(9);
  const colMask = new Uint16Array(9);
  const boxMask = new Uint16Array(9);
  const empties: number[] = [];

  for (let i = 0; i < 81; i++) {
    const d = board[i]!;
    if (d === 0) {
      empties.push(i);
      continue;
    }
    if (d < 1 || d > 9) return null;
    const b = bit(d);
    const r = ROW_OF[i]!;
    const c = COL_OF[i]!;
    const bx = BOX_OF[i]!;
    if ((rowMask[r]! & b) !== 0 || (colMask[c]! & b) !== 0 || (boxMask[bx]! & b) !== 0) {
      return null;
    }
    rowMask[r]! |= b;
    colMask[c]! |= b;
    boxMask[bx]! |= b;
  }

  return { board, rowMask, colMask, boxMask, empties };
}

/**
 * Counts valid solutions up to `limit` (default 2, sufficient to verify uniqueness).
 * Uses bitwise constraint masks + MRV (minimum remaining values) selection.
 */
export function countSolutions(input: Uint8Array, limit = 2): number {
  const state = initSearchState(input);
  if (!state) return 0;

  const { rowMask, colMask, boxMask, empties } = state;
  const totalEmpty = empties.length;
  let found = 0;

  function dfs(depth: number): void {
    if (found >= limit) return;
    if (depth === totalEmpty) {
      found++;
      return;
    }

    // MRV: pick empty cell with fewest valid candidates
    let bestIdx = depth;
    let bestMask = 0;
    let bestCount = 10;

    for (let k = depth; k < totalEmpty; k++) {
      const cell = empties[k]!;
      const used = rowMask[ROW_OF[cell]!]! | colMask[COL_OF[cell]!]! | boxMask[BOX_OF[cell]!]!;
      const cand = ALL_CANDIDATES & ~used;
      const cnt = POPCOUNT[cand]!;
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = k;
        bestMask = cand;
        if (cnt === 1) break;
      }
    }

    const cell = empties[bestIdx]!;
    empties[bestIdx] = empties[depth]!;
    empties[depth] = cell;

    const r = ROW_OF[cell]!;
    const c = COL_OF[cell]!;
    const bx = BOX_OF[cell]!;

    let mask = bestMask;
    while (mask !== 0) {
      const lowBit = mask & -mask;
      mask ^= lowBit;
      rowMask[r]! |= lowBit;
      colMask[c]! |= lowBit;
      boxMask[bx]! |= lowBit;
      dfs(depth + 1);
      rowMask[r]! ^= lowBit;
      colMask[c]! ^= lowBit;
      boxMask[bx]! ^= lowBit;
      if (found >= limit) break;
    }

    // Restore order
    empties[depth] = empties[bestIdx]!;
    empties[bestIdx] = cell;
  }

  dfs(0);
  return found;
}

/**
 * Solves a Sudoku board and returns the solution if solvable, or null if no solution exists.
 * If `requireUnique` is true, returns null when multiple solutions exist.
 */
export function solveBoard(input: Uint8Array, requireUnique = false): Uint8Array | null {
  const state = initSearchState(input);
  if (!state) return null;

  const { board, rowMask, colMask, boxMask, empties } = state;
  const totalEmpty = empties.length;
  let solution: Uint8Array | null = null;
  let found = 0;
  const limit = requireUnique ? 2 : 1;

  function dfs(depth: number): void {
    if (found >= limit) return;
    if (depth === totalEmpty) {
      found++;
      if (!solution) {
        solution = new Uint8Array(board);
      }
      return;
    }

    let bestIdx = depth;
    let bestMask = 0;
    let bestCount = 10;

    for (let k = depth; k < totalEmpty; k++) {
      const cell = empties[k]!;
      const used = rowMask[ROW_OF[cell]!]! | colMask[COL_OF[cell]!]! | boxMask[BOX_OF[cell]!]!;
      const cand = ALL_CANDIDATES & ~used;
      const cnt = POPCOUNT[cand]!;
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = k;
        bestMask = cand;
        if (cnt === 1) break;
      }
    }

    const cell = empties[bestIdx]!;
    empties[bestIdx] = empties[depth]!;
    empties[depth] = cell;

    const r = ROW_OF[cell]!;
    const c = COL_OF[cell]!;
    const bx = BOX_OF[cell]!;

    let mask = bestMask;
    while (mask !== 0) {
      const lowBit = mask & -mask;
      mask ^= lowBit;
      const digit = 32 - Math.clz32(lowBit);
      board[cell] = digit;
      rowMask[r]! |= lowBit;
      colMask[c]! |= lowBit;
      boxMask[bx]! |= lowBit;
      dfs(depth + 1);
      board[cell] = 0;
      rowMask[r]! ^= lowBit;
      colMask[c]! ^= lowBit;
      boxMask[bx]! ^= lowBit;
      if (found >= limit) break;
    }

    empties[depth] = empties[bestIdx]!;
    empties[bestIdx] = cell;
  }

  dfs(0);
  if (requireUnique && found !== 1) return null;
  return solution;
}

/**
 * Generates a uniformly random complete valid 9x9 Sudoku solution.
 */
export function generateCompleteGrid(rng: () => number = Math.random): Uint8Array {
  const board = new Uint8Array(81);
  const rowMask = new Uint16Array(9);
  const colMask = new Uint16Array(9);
  const boxMask = new Uint16Array(9);
  const order = Array.from({ length: 81 }, (_, i) => i);

  // Fill diagonal 3x3 boxes independently first for instant random diversity
  for (let b = 0; b < 3; b++) {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = digits.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = digits[i]!;
      digits[i] = digits[j]!;
      digits[j] = tmp;
    }
    let idx = 0;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        const r = b * 3 + dr;
        const c = b * 3 + dc;
        const cell = r * 9 + c;
        const d = digits[idx++]!;
        const m = bit(d);
        board[cell] = d;
        rowMask[r]! |= m;
        colMask[c]! |= m;
        boxMask[BOX_OF[cell]!]! |= m;
      }
    }
  }

  const empties = order.filter((cell) => board[cell] === 0);

  function fill(depth: number): boolean {
    if (depth === empties.length) return true;

    let bestIdx = depth;
    let bestMask = 0;
    let bestCount = 10;

    for (let k = depth; k < empties.length; k++) {
      const cell = empties[k]!;
      const used = rowMask[ROW_OF[cell]!]! | colMask[COL_OF[cell]!]! | boxMask[BOX_OF[cell]!]!;
      const cand = ALL_CANDIDATES & ~used;
      const cnt = POPCOUNT[cand]!;
      if (cnt === 0) return false;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = k;
        bestMask = cand;
        if (cnt === 1) break;
      }
    }

    const cell = empties[bestIdx]!;
    empties[bestIdx] = empties[depth]!;
    empties[depth] = cell;

    // Collect candidate digits and shuffle for randomness
    const digits: number[] = [];
    let m = bestMask;
    while (m !== 0) {
      const lb = m & -m;
      m ^= lb;
      digits.push(32 - Math.clz32(lb));
    }
    for (let i = digits.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = digits[i]!;
      digits[i] = digits[j]!;
      digits[j] = tmp;
    }

    const r = ROW_OF[cell]!;
    const c = COL_OF[cell]!;
    const bx = BOX_OF[cell]!;

    for (const d of digits) {
      const bm = bit(d);
      board[cell] = d;
      rowMask[r]! |= bm;
      colMask[c]! |= bm;
      boxMask[bx]! |= bm;
      if (fill(depth + 1)) return true;
      board[cell] = 0;
      rowMask[r]! ^= bm;
      colMask[c]! ^= bm;
      boxMask[bx]! ^= bm;
    }

    empties[depth] = empties[bestIdx]!;
    empties[bestIdx] = cell;
    return false;
  }

  fill(0);
  return board;
}

/**
 * Computes candidate bitmasks for all 81 cells from the currently placed digits.
 */
export function computeCandidates(board: Uint8Array): Uint16Array {
  const cands = new Uint16Array(81);
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) {
      cands[i] = 0;
      continue;
    }
    let used = 0;
    const peers = PEERS[i]!;
    for (let p = 0; p < peers.length; p++) {
      const d = board[peers[p]!]!;
      if (d !== 0) used |= bit(d);
    }
    cands[i] = ALL_CANDIDATES & ~used;
  }
  return cands;
}
