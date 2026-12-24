import { memo, useEffect, useMemo, useRef } from 'react';
import { BOX_OF, bit, maskToDigits, sees } from '../engine';
import type { ActiveGame, ActiveHint, GameSettings } from '../types/game';
import { BoardProofOverlay } from './BoardProofOverlay';
import {
  SUB_GRID_SEGMENTS,
  computeEliminationMask,
  computeStepOverlay,
  getCellEliminationClass,
} from './boardVisuals';

interface SudokuBoardProps {
  values: ActiveGame['values'];
  given: ActiveGame['given'];
  notes: ActiveGame['notes'];
  settings: GameSettings;
  selectedCell: number | null;
  highlightedDigit: number | null;
  conflictCells: Set<number>;
  activeHint: ActiveHint | null;
  paused: boolean;
  onCellTap: (cell: number) => void;
  onResume: () => void;
}

const NOTE_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const ROW_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
const COL_INDICES = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;

export const SudokuBoard = memo(function SudokuBoard({
  values,
  given,
  notes,
  settings,
  selectedCell,
  highlightedDigit,
  conflictCells,
  activeHint,
  paused,
  onCellTap,
  onResume,
}: SudokuBoardProps) {
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const gridRef = useRef<HTMLDivElement>(null);

  // Move DOM focus cleanly when keyboard navigation changes selectedCell while focus is inside grid
  useEffect(() => {
    if (selectedCell === null) return;
    if (gridRef.current?.contains(document.activeElement)) {
      cellRefs.current[selectedCell]?.focus({ preventScroll: true });
    }
  }, [selectedCell]);

  const elimMask = useMemo(
    () => computeEliminationMask(values, highlightedDigit, settings.eliminationScope),
    [values, highlightedDigit, settings.eliminationScope]
  );

  // Map hint stage -> visual overlay revealLevel:
  // Stage 1 (Nudge): 0 (no cells spoiled unless error warning)
  // Stage 2 (Pattern): 2 (evidence + links ONLY — NO answer spoilers!)
  // Stage 3 (Explain): 3 (evidence + links + result eliminations/placements)
  const hintRevealLevel: 0 | 1 | 2 | 3 = !activeHint
    ? 0
    : activeHint.isErrorWarning
    ? 3
    : activeHint.stage === 1
    ? 0
    : activeHint.stage === 2
    ? 2
    : 3;

  const hintOverlay = useMemo(
    () => computeStepOverlay(activeHint?.step ?? null, hintRevealLevel, Boolean(activeHint?.isErrorWarning)),
    [activeHint, hintRevealLevel]
  );

  const showingProofOverlay = hintRevealLevel >= 2 && !activeHint?.isErrorWarning;
  const activeTabCell = selectedCell ?? 0;

  return (
    <div
      className={`board-shell ${elimMask.active && !showingProofOverlay ? 'board-shell--eliminating' : ''}`}
      data-elim-contrast={settings.eliminationContrast}
    >
      <div
        ref={gridRef}
        className="sudoku-grid"
        role="grid"
        aria-label="Sudoku 9 by 9 board"
      >
        {ROW_INDICES.map((r) => (
          <div key={r} role="row" className="sudoku-row">
            {COL_INDICES.map((c) => {
              const idx = r * 9 + c;
              const b = BOX_OF[idx]!;
              const val = values[idx]!;
              const isGiven = given[idx]!;
              const isSelected = selectedCell === idx;
              const isMatch = highlightedDigit !== null && val === highlightedDigit;
              const isConflict = conflictCells.has(idx);

              const isEvidence = hintOverlay.evidenceCells.has(idx);
              const isSupport = !isEvidence && hintOverlay.supportCells.has(idx);
              const isResult = hintOverlay.resultCells.has(idx);
              const inUnitBase =
                hintOverlay.unitBase.row.has(r) ||
                hintOverlay.unitBase.col.has(c) ||
                hintOverlay.unitBase.box.has(b);
              const inUnitCover =
                !inUnitBase &&
                (hintOverlay.unitCover.row.has(r) ||
                  hintOverlay.unitCover.col.has(c) ||
                  hintOverlay.unitCover.box.has(b));

              const isPeerOfSelected =
                selectedCell !== null &&
                !isSelected &&
                !elimMask.active &&
                !showingProofOverlay &&
                sees(selectedCell, idx);

              const elimClass =
                !showingProofOverlay
                  ? getCellEliminationClass(idx, val, elimMask, settings.eliminationScope)
                  : '';

              const dimOtherDigit =
                !showingProofOverlay &&
                highlightedDigit !== null &&
                val !== 0 &&
                val !== highlightedDigit;

              const playerNoteMask = notes[idx]!;
              const roleMap = hintOverlay.candRoles.get(idx);

              // When showing a visual hint proof on empty cells without notes, reveal the proof candidates cleanly
              let effectiveNoteMask = playerNoteMask;
              if (val === 0 && roleMap && roleMap.size > 0) {
                for (const d of roleMap.keys()) {
                  effectiveNoteMask |= bit(d);
                }
              }

              const noteDigitsList = val === 0 && effectiveNoteMask !== 0 ? maskToDigits(effectiveNoteMask) : [];
              const ariaParts = [`Row ${r + 1} Column ${c + 1}`];
              if (val !== 0) {
                ariaParts.push(isGiven ? `given ${val}` : `${val}`);
              } else if (noteDigitsList.length > 0) {
                ariaParts.push(`notes ${noteDigitsList.join(' ')}`);
              } else {
                ariaParts.push('empty');
              }
              if (isConflict) ariaParts.push('conflict');

              const classes = [
                'cell',
                elimClass,
                inUnitBase ? 'cell--unit-base' : '',
                inUnitCover ? 'cell--unit-cover' : '',
                isSelected && !isMatch ? 'cell--selected' : '',
                isSelected && isMatch ? 'cell--selected-match' : '',
                isPeerOfSelected ? 'cell--peer' : '',
                isConflict ? 'cell--conflict' : '',
                isResult && activeHint?.isErrorWarning ? 'cell--hint-error' : '',
                isEvidence && !activeHint?.isErrorWarning ? 'cell--hint-focus' : '',
                isSupport && !activeHint?.isErrorWarning ? 'cell--hint-secondary' : '',
                isResult && !activeHint?.isErrorWarning && !isEvidence ? 'cell--hint-result' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <button
                  key={idx}
                  ref={(el) => {
                    cellRefs.current[idx] = el;
                  }}
                  type="button"
                  role="gridcell"
                  tabIndex={idx === activeTabCell ? 0 : -1}
                  aria-label={ariaParts.join(', ')}
                  aria-selected={isSelected}
                  className={classes}
                  onClick={() => onCellTap(idx)}
                >
                  {val !== 0 ? (
                    <span
                      className={[
                        'cell-digit',
                        isGiven ? 'cell-digit--given' : 'cell-digit--user',
                        isMatch ? 'cell-digit--match' : '',
                        dimOtherDigit ? 'cell-digit--dim' : '',
                        isConflict ? 'cell-digit--conflict' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {val}
                    </span>
                  ) : effectiveNoteMask !== 0 ? (
                    <span className="notes-grid" aria-hidden="true">
                      {NOTE_DIGITS.map((d) => {
                        const present = (effectiveNoteMask & bit(d)) !== 0;
                        const role = present ? roleMap?.get(d) : undefined;
                        const noteMatch =
                          present &&
                          !role &&
                          highlightedDigit === d;
                        return (
                          <span
                            key={d}
                            className={[
                              'note-digit',
                              elimClass === 'cell--elim-open' ? 'note-digit--on-open' : '',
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
          </div>
        ))}

        {/* Crisp SVG overlay for gapped inner hairlines + floating cyan 3x3 dividers */}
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

        {showingProofOverlay && hintOverlay.links.length > 0 && (
          <BoardProofOverlay links={hintOverlay.links} snapToDigit />
        )}
      </div>

      {paused && (
        <div className="pause-overlay" role="dialog" aria-modal="true" aria-label="Game paused">
          <div className="pause-card">
            <div className="pause-title">Paused</div>
            <button type="button" className="primary-btn pause-resume-btn" onClick={onResume}>
              Resume
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
