import { useMemo } from 'react';
import { BOX_OF, COL_OF, ROW_OF, bit, sees } from '../engine';
import type { ActiveGame, ActiveHint, GameSettings } from '../types/game';

interface SudokuBoardProps {
  game: ActiveGame;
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

export function SudokuBoard({
  game,
  settings,
  selectedCell,
  highlightedDigit,
  conflictCells,
  activeHint,
  paused,
  onCellTap,
  onResume,
}: SudokuBoardProps) {
  // Compute rows, cols, and boxes blocked by existing instances of the highlighted digit
  const eliminationInfo = useMemo(() => {
    const blockedRows = new Uint8Array(9);
    const blockedCols = new Uint8Array(9);
    const blockedBoxes = new Uint8Array(9);

    if (highlightedDigit === null || settings.eliminationScope === 'off') {
      return { active: false, blockedRows, blockedCols, blockedBoxes };
    }

    let foundAny = false;
    for (let i = 0; i < 81; i++) {
      if (game.values[i] === highlightedDigit) {
        blockedRows[ROW_OF[i]!] = 1;
        blockedCols[COL_OF[i]!] = 1;
        blockedBoxes[BOX_OF[i]!] = 1;
        foundAny = true;
      }
    }

    return { active: foundAny, blockedRows, blockedCols, blockedBoxes };
  }, [game.values, highlightedDigit, settings.eliminationScope]);

  const hintSets = useMemo(() => {
    const focus = new Set<number>();
    const secondary = new Set<number>();
    const elimMap = new Map<number, Set<number>>();
    if (activeHint?.step) {
      for (const c of activeHint.step.focusCells) focus.add(c);
      for (const c of activeHint.step.secondaryCells) secondary.add(c);
      for (const e of activeHint.step.eliminations) {
        if (!elimMap.has(e.cell)) elimMap.set(e.cell, new Set());
        elimMap.get(e.cell)!.add(e.digit);
      }
    }
    return { focus, secondary, elimMap };
  }, [activeHint]);

  // Precompute gapped hairline ticks inside each 3x3 block (matches the clean airy look!)
  const subGridLines = useMemo(() => {
    const segs: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    // Vertical inner lines at cols 1,2, 4,5, 7,8
    for (const c of [1, 2, 4, 5, 7, 8]) {
      const x = c * 100;
      for (let r = 0; r < 9; r++) {
        segs.push({ x1: x, y1: r * 100 + 20, x2: x, y2: r * 100 + 80 });
      }
    }
    // Horizontal inner lines at rows 1,2, 4,5, 7,8
    for (const r of [1, 2, 4, 5, 7, 8]) {
      const y = r * 100;
      for (let c = 0; c < 9; c++) {
        segs.push({ x1: c * 100 + 20, y1: y, x2: c * 100 + 80, y2: y });
      }
    }
    return segs;
  }, []);

  const depth = settings.eliminationDepth;

  return (
    <div
      className={`board-shell ${eliminationInfo.active ? 'board-shell--eliminating' : ''}`}
      data-elim-depth={depth}
    >
      <div
        className="sudoku-grid"
        role="grid"
        aria-label="Sudoku board"
      >
        {game.values.map((val, idx) => {
          const r = ROW_OF[idx]!;
          const c = COL_OF[idx]!;
          const b = BOX_OF[idx]!;
          const isGiven = game.given[idx]!;
          const isSelected = selectedCell === idx;
          const isMatch = highlightedDigit !== null && val === highlightedDigit;
          const isConflict = conflictCells.has(idx);
          const isHintFocus = hintSets.focus.has(idx);
          const isHintSecondary = !isHintFocus && hintSets.secondary.has(idx);
          const isPeerOfSelected =
            selectedCell !== null &&
            !isSelected &&
            !eliminationInfo.active &&
            sees(selectedCell, idx);

          // Elimination state for this cell (continuous dark bands right through matching digits)
          let elimClass = '';
          if (eliminationInfo.active) {
            const inBlockedRow = eliminationInfo.blockedRows[r] === 1;
            const inBlockedCol = eliminationInfo.blockedCols[c] === 1;
            const inBlockedBox =
              settings.eliminationScope === 'row-col-box' &&
              eliminationInfo.blockedBoxes[b] === 1;

            if (inBlockedRow && inBlockedCol) {
              elimClass = 'cell--elim-inter';
            } else if (inBlockedRow || inBlockedCol) {
              elimClass = 'cell--elim-line';
            } else if (inBlockedBox) {
              elimClass = 'cell--elim-box';
            } else if (val === 0) {
              elimClass = 'cell--elim-open';
            }
          }

          const dimOtherDigit =
            settings.dimOtherDigits &&
            highlightedDigit !== null &&
            val !== 0 &&
            val !== highlightedDigit;

          const noteMask = game.notes[idx]!;
          const elimDigitsForCell = hintSets.elimMap.get(idx);

          const classes = [
            'cell',
            elimClass,
            isSelected && !isMatch ? 'cell--selected' : '',
            isSelected && isMatch ? 'cell--selected-match' : '',
            isPeerOfSelected ? 'cell--peer' : '',
            isConflict ? 'cell--conflict' : '',
            isHintFocus ? (activeHint?.isErrorWarning ? 'cell--hint-error' : 'cell--hint-focus') : '',
            isHintSecondary ? 'cell--hint-secondary' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <button
              key={idx}
              type="button"
              role="gridcell"
              aria-label={`Row ${r + 1} Column ${c + 1}${val ? `, value ${val}` : ', empty'}`}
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
              ) : noteMask !== 0 ? (
                <span className="notes-grid" aria-hidden="true">
                  {NOTE_DIGITS.map((d) => {
                    const present = (noteMask & bit(d)) !== 0;
                    const noteMatch =
                      present &&
                      settings.highlightMatchingNotes &&
                      highlightedDigit === d;
                    const noteElim = present && elimDigitsForCell?.has(d);
                    return (
                      <span
                        key={d}
                        className={[
                          'note-digit',
                          noteMatch ? 'note-digit--match' : '',
                          noteElim ? 'note-digit--elim' : '',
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

        {/* Crisp SVG overlay for gapped inner hairlines + floating cyan 3x3 dividers */}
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
      </div>

      {paused && (
        <div className="pause-overlay" onClick={onResume}>
          <div className="pause-card">
            <div className="pause-title">Paused</div>
            <div className="pause-sub">Tap anywhere to resume</div>
          </div>
        </div>
      )}
    </div>
  );
}
