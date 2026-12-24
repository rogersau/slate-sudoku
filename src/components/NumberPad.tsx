interface NumberPadProps {
  remainingCounts: number[];
  highlightedDigit: number | null;
  lockedTool: number | 'erase' | null;
  pencilMode: boolean;
  onDigitTap: (digit: number) => void;
  onEraseTap: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function NumberPad({
  remainingCounts,
  highlightedDigit,
  lockedTool,
  pencilMode,
  onDigitTap,
  onEraseTap,
}: NumberPadProps) {
  return (
    <div className="numpad" role="group" aria-label="Number pad">
      {DIGITS.map((d) => {
        const remaining = remainingCounts[d] ?? 0;
        const isLocked = lockedTool === d;
        const isHighlighted = highlightedDigit === d;
        const isDone = remaining === 0;

        const cls = [
          'numpad-btn',
          isHighlighted ? 'numpad-btn--active' : '',
          isLocked ? 'numpad-btn--locked' : '',
          isDone && !isHighlighted ? 'numpad-btn--done' : '',
          pencilMode ? 'numpad-btn--pencil' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={d}
            type="button"
            className={cls}
            onClick={() => onDigitTap(d)}
            aria-label={`Digit ${d}, ${remaining} remaining`}
            aria-pressed={isHighlighted}
          >
            <span className="numpad-digit">{d}</span>
            <span className="numpad-count">{remaining}</span>
          </button>
        );
      })}

      <button
        type="button"
        className={`numpad-btn numpad-btn--erase ${lockedTool === 'erase' ? 'numpad-btn--active numpad-btn--locked' : ''}`}
        onClick={onEraseTap}
        aria-label="Erase cell"
        aria-pressed={lockedTool === 'erase'}
      >
        <span className="numpad-digit numpad-digit--x">X</span>
      </button>
    </div>
  );
}
