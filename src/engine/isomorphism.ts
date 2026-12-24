export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Applies a random symmetry-preserving Sudoku isomorphism (digit permutation,
 * band/stack shuffles, row/col shuffles within bands/stacks, and optional transpose).
 * Strictly preserves uniqueness, exact solution structure, and human logical difficulty!
 */
export function applyIsomorphism(
  puzzle: string,
  solution: string,
  rng: () => number = Math.random
): { puzzle: string; solution: string } {
  // Digit map 1..9 -> 1..9
  const digitPerm = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  const digitMap = (ch: string): string => {
    if (ch === '0' || ch === '.') return '0';
    const d = Number(ch);
    return String(digitPerm[d - 1]!);
  };

  // Row permutation: permute bands, then rows within each band
  const bands = shuffle([0, 1, 2], rng);
  const rowPerm: number[] = [];
  for (const band of bands) {
    for (const offset of shuffle([0, 1, 2], rng)) {
      rowPerm.push(band * 3 + offset);
    }
  }

  // Col permutation: permute stacks, then cols within each stack
  const stacks = shuffle([0, 1, 2], rng);
  const colPerm: number[] = [];
  for (const stack of stacks) {
    for (const offset of shuffle([0, 1, 2], rng)) {
      colPerm.push(stack * 3 + offset);
    }
  }

  const transpose = rng() < 0.5;

  const pOut = new Array<string>(81);
  const sOut = new Array<string>(81);

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const srcR = rowPerm[r]!;
      const srcC = colPerm[c]!;
      const srcIdx = transpose ? srcC * 9 + srcR : srcR * 9 + srcC;
      const dstIdx = r * 9 + c;
      pOut[dstIdx] = digitMap(puzzle[srcIdx]!);
      sOut[dstIdx] = digitMap(solution[srcIdx]!);
    }
  }

  return {
    puzzle: pOut.join(''),
    solution: sOut.join(''),
  };
}
