import {
  BOX_OF,
  COL_OF,
  ROW_OF,
  type CandidateHighlightRole,
  type SolveStep,
  type VisualLink,
} from '../engine';
import type { EliminationScope } from '../types/game';

export interface EliminationMask {
  active: boolean;
  blockedRows: Uint8Array;
  blockedCols: Uint8Array;
  blockedBoxes: Uint8Array;
}

export function computeEliminationMask(
  values: number[],
  highlightedDigit: number | null,
  scope: EliminationScope
): EliminationMask {
  const blockedRows = new Uint8Array(9);
  const blockedCols = new Uint8Array(9);
  const blockedBoxes = new Uint8Array(9);

  if (highlightedDigit === null || scope === 'off') {
    return { active: false, blockedRows, blockedCols, blockedBoxes };
  }

  let foundAny = false;
  for (let i = 0; i < 81; i++) {
    if (values[i] === highlightedDigit) {
      blockedRows[ROW_OF[i]!] = 1;
      blockedCols[COL_OF[i]!] = 1;
      blockedBoxes[BOX_OF[i]!] = 1;
      foundAny = true;
    }
  }

  return { active: foundAny, blockedRows, blockedCols, blockedBoxes };
}

export function getCellEliminationClass(
  cellIdx: number,
  val: number,
  mask: EliminationMask,
  scope: EliminationScope
): '' | 'cell--elim-line' | 'cell--elim-box' | 'cell--elim-open' {
  if (!mask.active) return '';
  const inRow = mask.blockedRows[ROW_OF[cellIdx]!] === 1;
  const inCol = mask.blockedCols[COL_OF[cellIdx]!] === 1;
  if (inRow || inCol) return 'cell--elim-line';
  if (scope === 'row-col-box' && mask.blockedBoxes[BOX_OF[cellIdx]!] === 1) {
    return 'cell--elim-box';
  }
  if (val === 0) return 'cell--elim-open';
  return '';
}

export interface StepOverlayData {
  evidenceCells: Set<number>;
  supportCells: Set<number>;
  resultCells: Set<number>;
  candRoles: Map<number, Map<number, CandidateHighlightRole>>;
  unitBase: { row: Set<number>; col: Set<number>; box: Set<number> };
  unitCover: { row: Set<number>; col: Set<number>; box: Set<number> };
  links: VisualLink[];
  /** Cells whose candidates/content should stay crisp while unrelated cells gently dim in focus mode */
  activeRegionCells: Set<number>;
}

/**
 * Strictly separates pattern evidence (revealed at stages 1 & 2) from conclusion/result
 * (revealed ONLY at stage 3) so hints and walkthroughs NEVER spoil answers early!
 * Also preserves colorB on contradiction proofs at stage 1/2 before transitioning to eliminate at stage 3.
 */
export function computeStepOverlay(
  step: SolveStep | null,
  revealLevel: 0 | 1 | 2 | 3,
  isErrorWarning = false
): StepOverlayData {
  const evidenceCells = new Set<number>();
  const supportCells = new Set<number>();
  const resultCells = new Set<number>();
  const candRoles = new Map<number, Map<number, CandidateHighlightRole>>();
  const unitBase = { row: new Set<number>(), col: new Set<number>(), box: new Set<number>() };
  const unitCover = { row: new Set<number>(), col: new Set<number>(), box: new Set<number>() };
  let links: VisualLink[] = [];
  const activeRegionCells = new Set<number>();

  if (!step || revealLevel === 0) {
    return { evidenceCells, supportCells, resultCells, candRoles, unitBase, unitCover, links, activeRegionCells };
  }

  const visual = step.visual;

  if (isErrorWarning) {
    for (const c of visual?.resultCells ?? step.focusCells) {
      resultCells.add(c);
      activeRegionCells.add(c);
    }
    return { evidenceCells, supportCells, resultCells, candRoles, unitBase, unitCover, links, activeRegionCells };
  }

  // Stage 1+: Pattern evidence ONLY (never pure elimination targets!)
  const evList = visual?.evidenceCells ?? step.focusCells;
  const supList = visual?.supportCells ?? step.secondaryCells;
  for (const c of evList) {
    evidenceCells.add(c);
    activeRegionCells.add(c);
  }
  for (const c of supList) {
    supportCells.add(c);
    activeRegionCells.add(c);
  }

  if (visual?.unitHighlights) {
    for (const u of visual.unitHighlights) {
      if (u.role === 'base') {
        unitBase[u.kind].add(u.index);
      } else if (revealLevel >= 2) {
        unitCover[u.kind].add(u.index);
      }
    }
  }

  // Stage 2+: Proof links (strong / weak / wing / fish / group)
  if (revealLevel >= 2 && visual?.links) {
    links = visual.links;
  }

  // Candidate roles: apply non-result roles first, then override with result roles ONLY at stage 3
  if (visual?.candidateHighlights) {
    for (const ch of visual.candidateHighlights) {
      if (ch.role === 'eliminate' || ch.role === 'place') continue;
      if (!candRoles.has(ch.cell)) candRoles.set(ch.cell, new Map());
      candRoles.get(ch.cell)!.set(ch.digit, ch.role);
      activeRegionCells.add(ch.cell);
    }
    if (revealLevel >= 3) {
      for (const ch of visual.candidateHighlights) {
        if (ch.role !== 'eliminate' && ch.role !== 'place') continue;
        if (!candRoles.has(ch.cell)) candRoles.set(ch.cell, new Map());
        candRoles.get(ch.cell)!.set(ch.digit, ch.role);
        activeRegionCells.add(ch.cell);
      }
    }
  }

  // Stage 3: Explicit result cells & fallback candidate highlights
  if (revealLevel >= 3) {
    const resList =
      visual?.resultCells ??
      [...step.placements.map((p) => p.cell), ...step.eliminations.map((e) => e.cell)];
    for (const c of resList) {
      resultCells.add(c);
      activeRegionCells.add(c);
    }
    if (!visual?.candidateHighlights) {
      for (const e of step.eliminations) {
        if (!candRoles.has(e.cell)) candRoles.set(e.cell, new Map());
        candRoles.get(e.cell)!.set(e.digit, 'eliminate');
      }
      for (const p of step.placements) {
        if (!candRoles.has(p.cell)) candRoles.set(p.cell, new Map());
        candRoles.get(p.cell)!.set(p.digit, 'place');
      }
    }
  }

  return { evidenceCells, supportCells, resultCells, candRoles, unitBase, unitCover, links, activeRegionCells };
}

export const SUB_GRID_SEGMENTS: Array<{ x1: number; y1: number; x2: number; y2: number }> = (() => {
  const segs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (const c of [1, 2, 4, 5, 7, 8]) {
    const x = c * 100;
    for (let r = 0; r < 9; r++) {
      segs.push({ x1: x, y1: r * 100 + 20, x2: x, y2: r * 100 + 80 });
    }
  }
  for (const r of [1, 2, 4, 5, 7, 8]) {
    const y = r * 100;
    for (let c = 0; c < 9; c++) {
      segs.push({ x1: c * 100 + 20, y1: y, x2: c * 100 + 80, y2: y });
    }
  }
  return segs;
})();
