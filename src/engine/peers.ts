export const ALL_CANDIDATES = 0x1ff; // bits 0..8 representing digits 1..9

export const ROW_OF = new Int8Array(81);
export const COL_OF = new Int8Array(81);
export const BOX_OF = new Int8Array(81);

export const ROWS: number[][] = Array.from({ length: 9 }, () => []);
export const COLS: number[][] = Array.from({ length: 9 }, () => []);
export const BOXES: number[][] = Array.from({ length: 9 }, () => []);

export interface UnitInfo {
  index: number;
  kind: 'row' | 'col' | 'box';
  unitNumber: number; // 0..8
  label: string;
  cells: number[];
}

export const ALL_UNITS: UnitInfo[] = [];
export const PEERS: number[][] = Array.from({ length: 81 }, () => []);

// Precomputed 81x81 boolean lookup for instant `sees(a, b)` checks
const SEES_TABLE = new Uint8Array(81 * 81);

for (let i = 0; i < 81; i++) {
  const r = Math.floor(i / 9);
  const c = i % 9;
  const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
  ROW_OF[i] = r;
  COL_OF[i] = c;
  BOX_OF[i] = b;
  ROWS[r]!.push(i);
  COLS[c]!.push(i);
  BOXES[b]!.push(i);
}

for (let r = 0; r < 9; r++) {
  ALL_UNITS.push({
    index: ALL_UNITS.length,
    kind: 'row',
    unitNumber: r,
    label: `Row ${r + 1}`,
    cells: ROWS[r]!,
  });
}
for (let c = 0; c < 9; c++) {
  ALL_UNITS.push({
    index: ALL_UNITS.length,
    kind: 'col',
    unitNumber: c,
    label: `Col ${c + 1}`,
    cells: COLS[c]!,
  });
}
for (let b = 0; b < 9; b++) {
  ALL_UNITS.push({
    index: ALL_UNITS.length,
    kind: 'box',
    unitNumber: b,
    label: `Box ${b + 1}`,
    cells: BOXES[b]!,
  });
}

for (let a = 0; a < 81; a++) {
  const ra = ROW_OF[a]!;
  const ca = COL_OF[a]!;
  const ba = BOX_OF[a]!;
  for (let b = 0; b < 81; b++) {
    if (a === b) continue;
    if (ROW_OF[b] === ra || COL_OF[b] === ca || BOX_OF[b] === ba) {
      PEERS[a]!.push(b);
      SEES_TABLE[a * 81 + b] = 1;
    }
  }
}

export function sees(a: number, b: number): boolean {
  return SEES_TABLE[a * 81 + b] === 1;
}

export function bit(digit: number): number {
  return 1 << (digit - 1);
}

// Lookup tables for 9-bit masks (0..511)
export const POPCOUNT = new Uint8Array(512);
export const LOWEST_DIGIT = new Uint8Array(512);
export const MASK_DIGITS: number[][] = new Array(512);

for (let m = 0; m < 512; m++) {
  let count = 0;
  let first = 0;
  const digits: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if ((m & (1 << (d - 1))) !== 0) {
      count++;
      if (first === 0) first = d;
      digits.push(d);
    }
  }
  POPCOUNT[m] = count;
  LOWEST_DIGIT[m] = first;
  MASK_DIGITS[m] = digits;
}

export function popcount(mask: number): number {
  return POPCOUNT[mask & ALL_CANDIDATES]!;
}

export function lowestDigit(mask: number): number {
  return LOWEST_DIGIT[mask & ALL_CANDIDATES]!;
}

export function maskToDigits(mask: number): number[] {
  return MASK_DIGITS[mask & ALL_CANDIDATES]!;
}

export function cellLabel(cell: number): string {
  return `R${ROW_OF[cell]! + 1}C${COL_OF[cell]! + 1}`;
}

export function cellIndex(row: number, col: number): number {
  return row * 9 + col;
}
