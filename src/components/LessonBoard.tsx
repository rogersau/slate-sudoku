import { useMemo } from 'react';
import {
  BOX_OF,
  COL_OF,
  ROW_OF,
  applyStep,
  bit,
  createSolverState,
  type SolveStep,
} from '../engine';
import type { GameSettings } from '../types/game';
import { BoardProofOverlay } from './BoardProofOverlay';
import {
  SUB_GRID_SEGMENTS,
  computeEliminationMask,
  computeStepOverlay,
  getCellEliminationClass,
} from './boardVisuals';

interface LessonBoardProps {
  boardValues: number[];
  cands: number[];
  step: SolveStep | null;
  /**
   * 0 = clean board (Drill mode before revealing pattern)
   * 1 = spot pattern (evidence + base units only — NO spoilers!)
   * 2 = trace logic (+ proof links + cover units — STILL no answer spoilers!)
   * 3 = full proof (+ red eliminations / green placements)
   */
  revealLevel: 0 | 1 | 2 | 3;
  /** Focused teaching mode dims unrelated clues & hides noise candidates so the pattern jumps out */
  focusOnly?: boolean;
  applied?: boolean;
  highlightedDigit: number | null;
  selectedCell: number | null;
  foundKeys?: Set<string>;
  isPlacementDrill?: boolean;
  settings: GameSettings;
  onCellTap: (cell: number) => void;
}

const NOTE_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function LessonBoard({
  boardValues,
  cands,
  step,
  revealLevel,
  focusOnly = false,
  applied = false,
  highlightedDigit,
  selectedCell,
  foundKeys,
  isPlacementDrill = false,
  settings,
  onCellTap,
}: LessonBoardProps) {
  const elimMask = useMemo(
    () => computeEliminationMask(boardValues, highlightedDigit, settings.eliminationScope),
    [boardValues, highlightedDigit, settings.eliminationScope]
  );

  const overlay = useMemo(
    () => computeStepOverlay(step, revealLevel, false),
    [revealLevel, step]
  );

  // Real Preview After: runs engine applyStep on a copied state so placements also clear peer candidates!
  const { displayValues, displayCands } = useMemo(() => {
    if (applied && step) {
      const state = createSolverState(Uint8Array.from(boardValues), Uint16Array.from(cands));
      applyStep(state, step);
      return {
        displayValues: Array.from(state.board),
        displayCands: Array.from(state.cands),
      };
    }
    return { displayValues: boardValues, displayCands: cands };
  }, [applied, boardValues, cands, step]);

  const showElimShading = elimMask.active && revealLevel === 0;
  const isSingleDigitStep = Boolean(step?.digit && (
    step.technique === 'pointing' ||
    step.technique === 'claiming' ||
    step.technique === 'x-wing' ||
    step.technique === 'swordfish' ||
    step.technique === 'jellyfish' ||
    step.technique === 'skyscraper' ||
    step.technique === 'two-string-kite' ||
    step.technique === 'empty-rectangle' ||
    step.technique === 'simple-coloring' ||
    step.technique === 'x-chain'
  ));

  return (
    <div
      className={`board-shell board-shell--lesson ${showElimShading ? 'board-shell--eliminating' : ''}`}
      data-elim-contrast={settings.eliminationContrast}
    >
      <div className="sudoku-grid" role="grid" aria-label="Technique demonstration board">
        {displayValues.map((val, idx) => {
          const r = ROW_OF[idx]!;
          const c = COL_OF[idx]!;
          const b = BOX_OF[idx]!;
          const isSelected = selectedCell === idx;
          const isMatch = highlightedDigit !== null && val === highlightedDigit;

          const isEvidence = !applied && overlay.evidenceCells.has(idx);
          const isSupport = !applied && !isEvidence && overlay.supportCells.has(idx);
          const isResult = !applied && overlay.resultCells.has(idx);
          const inUnitBase =
            overlay.unitBase.row.has(r) ||
            overlay.unitBase.col.has(c) ||
            overlay.unitBase.box.has(b);
          const inUnitCover =
            !inUnitBase &&
            (overlay.unitCover.row.has(r) ||
              overlay.unitCover.col.has(c) ||
              overlay.unitCover.box.has(b));

          const elimClass = showElimShading
            ? getCellEliminationClass(idx, val, elimMask, settings.eliminationScope)
            : '';

          const roleMap = applied ? undefined : overlay.candRoles.get(idx);
          const fullNoteMask = displayCands[idx]!;

          // Focused visual filtering so learners see ONLY the evidence + relevant candidates instead of 250 noisy notes!
          let visibleNoteMask = fullNoteMask;
          if (focusOnly && val === 0 && step && revealLevel > 0) {
            if (isSingleDigitStep && step.digit) {
              visibleNoteMask = fullNoteMask & bit(step.digit);
            } else if (overlay.activeRegionCells.has(idx) || inUnitBase) {
              visibleNoteMask = fullNoteMask;
            } else {
              visibleNoteMask = 0;
            }
          } else if (focusOnly && val === 0 && highlightedDigit !== null && revealLevel === 0) {
            // In single-digit drills with focus mode, show only the highlighted digit cleanly!
            visibleNoteMask = fullNoteMask & bit(highlightedDigit);
          }

          const wasPlacedByStep = applied && step?.placements.some((p) => p.cell === idx);
          const muteGivenInFocus =
            focusOnly &&
            val !== 0 &&
            !wasPlacedByStep &&
            !isMatch &&
            revealLevel > 0 &&
            !inUnitBase &&
            !inUnitCover;

          const classes = [
            'cell',
            elimClass,
            inUnitBase ? 'cell--unit-base' : '',
            inUnitCover ? 'cell--unit-cover' : '',
            isSelected ? 'cell--selected' : '',
            isEvidence ? 'cell--hint-focus' : '',
            isSupport ? 'cell--hint-secondary' : '',
            isResult && !isEvidence ? 'cell--hint-result' : '',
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
                    (showElimShading && !isMatch) || muteGivenInFocus ? 'cell-digit--dim' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {val}
                </span>
              ) : visibleNoteMask !== 0 ? (
                <span className="notes-grid" aria-hidden="true">
                  {NOTE_DIGITS.map((d) => {
                    const present = (visibleNoteMask & bit(d)) !== 0;
                    const foundByUser = present && foundKeys?.has(`${idx}:${d}`);
                    const role = foundByUser
                      ? isPlacementDrill
                        ? 'place'
                        : 'found-elim'
                      : present
                      ? roleMap?.get(d)
                      : undefined;
                    const noteMatch = present && !role && highlightedDigit === d;
                    const isLargeSingle =
                      focusOnly && isSingleDigitStep && present && d === step?.digit;

                    return (
                      <span
                        key={d}
                        className={[
                          'note-digit',
                          elimClass === 'cell--elim-open' ? 'note-digit--on-open' : '',
                          noteMatch ? 'note-digit--match' : '',
                          isLargeSingle ? 'note-digit--solo-focus' : '',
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
            {SUB_GRID_SEGMENTS.map((l, i) => (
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

        {!applied && overlay.links.length > 0 && (
          <BoardProofOverlay links={overlay.links} snapToDigit />
        )}
      </div>
    </div>
  );
}
