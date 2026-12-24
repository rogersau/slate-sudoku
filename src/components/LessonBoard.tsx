import { useMemo } from 'react';
import {
  BOX_OF,
  COL_OF,
  ROW_OF,
  bit,
  type CandidateHighlightRole,
  type SolveStep,
} from '../engine';
import type { GameSettings } from '../types/game';
import { BoardProofOverlay } from './BoardProofOverlay';

interface LessonBoardProps {
  boardValues: number[];
  cands: number[];
  step: SolveStep | null;
  /**
   * 0 = clean board (no pattern shown — used in Drill mode before hints)
   * 1 = spot pattern (unit highlights + focus/secondary cells + pattern candidates)
   * 2 = trace logic (+ SVG strong/weak/wing proof links)
   * 3 = full proof (+ red elimination / green placement highlights)
   */
  revealLevel: 0 | 1 | 2 | 3;
  applied?: boolean;
  highlightedDigit: number | null;
  selectedCell: number | null;
  foundKeys?: Set<string>;
  settings: GameSettings;
  onCellTap: (cell: number) => void;
}

const NOTE_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function LessonBoard({
  boardValues,
  cands,
  step,
  revealLevel,
  applied = false,
  highlightedDigit,
  selectedCell,
  foundKeys,
  settings,
  onCellTap,
}: LessonBoardProps) {
  const eliminationInfo = useMemo(() => {
    const blockedRows = new Uint8Array(9);
    const blockedCols = new Uint8Array(9);
    const blockedBoxes = new Uint8Array(9);

    if (highlightedDigit === null || settings.eliminationScope === 'off') {
      return { active: false, blockedRows, blockedCols, blockedBoxes };
    }

    let foundAny = false;
    for (let i = 0; i < 81; i++) {
      if (boardValues[i] === highlightedDigit) {
        blockedRows[ROW_OF[i]!] = 1;
        blockedCols[COL_OF[i]!] = 1;
        blockedBoxes[BOX_OF[i]!] = 1;
        foundAny = true;
      }
    }

    return { active: foundAny, blockedRows, blockedCols, blockedBoxes };
  }, [boardValues, highlightedDigit, settings.eliminationScope]);

  const visualData = useMemo(() => {
    const focus = new Set<number>();
    const secondary = new Set<number>();
    const candRoles = new Map<number, Map<number, CandidateHighlightRole>>();
    const unitBase = { row: new Set<number>(), col: new Set<number>(), box: new Set<number>() };
    const unitCover = { row: new Set<number>(), col: new Set<number>(), box: new Set<number>() };
    let links: NonNullable<NonNullable<SolveStep['visual']>['links']> = [];

    if (!step || revealLevel === 0) {
      return { focus, secondary, candRoles, unitBase, unitCover, links };
    }

    for (const c of step.focusCells) focus.add(c);
    for (const c of step.secondaryCells) secondary.add(c);

    const visual = step.visual;
    if (visual?.unitHighlights) {
      for (const u of visual.unitHighlights) {
        if (u.role === 'base') unitBase[u.kind].add(u.index);
        else if (revealLevel >= 2) unitCover[u.kind].add(u.index);
      }
    }

    if (revealLevel >= 2 && visual?.links) {
      links = visual.links;
    }

    if (visual?.candidateHighlights) {
      for (const ch of visual.candidateHighlights) {
        if (revealLevel < 3 && (ch.role === 'eliminate' || ch.role === 'place')) {
          continue;
        }
        if (!candRoles.has(ch.cell)) candRoles.set(ch.cell, new Map());
        candRoles.get(ch.cell)!.set(ch.digit, ch.role);
      }
    } else if (revealLevel >= 3) {
      for (const e of step.eliminations) {
        if (!candRoles.has(e.cell)) candRoles.set(e.cell, new Map());
        candRoles.get(e.cell)!.set(e.digit, 'eliminate');
      }
      for (const p of step.placements) {
        if (!candRoles.has(p.cell)) candRoles.set(p.cell, new Map());
        candRoles.get(p.cell)!.set(p.digit, 'place');
      }
    }

    return { focus, secondary, candRoles, unitBase, unitCover, links };
  }, [revealLevel, step]);

  const subGridLines = useMemo(() => {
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
  }, []);

  // Compute displayed values & candidate masks (supporting Before/After applied toggle!)
  const { displayValues, displayCands } = useMemo(() => {
    const vals = [...boardValues];
    const masks = [...cands];
    if (applied && step) {
      for (const p of step.placements) {
        vals[p.cell] = p.digit;
        masks[p.cell] = 0;
      }
      for (const e of step.eliminations) {
        masks[e.cell] = masks[e.cell]! & ~bit(e.digit);
      }
    }
    return { displayValues: vals, displayCands: masks };
  }, [applied, boardValues, cands, step]);

  const showElimShading = eliminationInfo.active && revealLevel === 0;

  return (
    <div
      className={`board-shell board-shell--lesson ${showElimShading ? 'board-shell--eliminating' : ''}`}
      data-elim-depth={settings.eliminationDepth}
    >
      <div className="sudoku-grid" role="grid" aria-label="Technique demonstration board">
        {displayValues.map((val, idx) => {
          const r = ROW_OF[idx]!;
          const c = COL_OF[idx]!;
          const b = BOX_OF[idx]!;
          const isSelected = selectedCell === idx;
          const isMatch = highlightedDigit !== null && val === highlightedDigit;
          const isFocus = visualData.focus.has(idx);
          const isSecondary = !isFocus && visualData.secondary.has(idx);
          const inUnitBase =
            visualData.unitBase.row.has(r) ||
            visualData.unitBase.col.has(c) ||
            visualData.unitBase.box.has(b);
          const inUnitCover =
            !inUnitBase &&
            (visualData.unitCover.row.has(r) ||
              visualData.unitCover.col.has(c) ||
              visualData.unitCover.box.has(b));

          let elimClass = '';
          if (showElimShading) {
            const inBlockedRow = eliminationInfo.blockedRows[r] === 1;
            const inBlockedCol = eliminationInfo.blockedCols[c] === 1;
            const inBlockedBox =
              settings.eliminationScope === 'row-col-box' &&
              eliminationInfo.blockedBoxes[b] === 1;
            if (inBlockedRow && inBlockedCol) elimClass = 'cell--elim-inter';
            else if (inBlockedRow || inBlockedCol) elimClass = 'cell--elim-line';
            else if (inBlockedBox) elimClass = 'cell--elim-box';
            else if (val === 0) elimClass = 'cell--elim-open';
          }

          const roleMap = applied ? undefined : visualData.candRoles.get(idx);
          const noteMask = displayCands[idx]!;
          const wasPlacedByStep = applied && step?.placements.some((p) => p.cell === idx);

          const classes = [
            'cell',
            elimClass,
            inUnitBase ? 'cell--unit-base' : '',
            inUnitCover ? 'cell--unit-cover' : '',
            isSelected ? 'cell--selected' : '',
            isFocus && !applied ? 'cell--hint-focus' : '',
            isSecondary && !applied ? 'cell--hint-secondary' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              aria-label={`Row ${r + 1} Column ${c + 1}${val ? `, ${val}` : ''}`}
              className={classes}
              onClick={() => onCellTap(idx)}
            >
              {val !== 0 ? (
                <span
                  className={[
                    'cell-digit',
                    wasPlacedByStep ? 'cell-digit--user cell-digit--match' : 'cell-digit--given',
                    isMatch ? 'cell-digit--match' : '',
                    showElimShading && !isMatch ? 'cell-digit--dim' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {val}
                </span>
              ) : noteMask !== 0 ? (
                <span className="notes-grid" aria-hidden="true">
                  {NOTE_DIGITS.map((d) => {
                    const present = (noteMask & bit(d)) !== 0;
                    const foundByUser = present && foundKeys?.has(`${idx}:${d}`);
                    const role = foundByUser
                      ? 'place'
                      : present
                      ? roleMap?.get(d)
                      : undefined;
                    const noteMatch = present && !role && highlightedDigit === d;
                    return (
                      <span
                        key={d}
                        className={[
                          'note-digit',
                          noteMatch ? 'note-digit--match' : '',
                          role ? `note-digit--role-${role}` : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {present ? d : ''}
                      </span>
                    );
                  })}
                </span>
              ) : null}
            </button>
          );
        })}

        <svg
          className="board-lines"
          viewBox="0 0 900 900"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <g className="board-lines__sub">
            {subGridLines.map((l, i) => (
              <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
            ))}
          </g>
          <g className="board-lines__box">
            <line x1="300" y1="0" x2="300" y2="900" />
            <line x1="600" y1="0" x2="600" y2="900" />
            <line x1="0" y1="300" x2="900" y2="300" />
            <line x1="0" y1="600" x2="900" y2="600" />
          </g>
        </svg>

        {!applied && visualData.links.length > 0 && (
          <BoardProofOverlay links={visualData.links} snapToDigit />
        )}
      </div>
    </div>
  );
}
