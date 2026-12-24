import { useRef } from 'react';
import { LockIcon } from './Icons';

interface NumberPadProps {
  remainingCounts: number[];
  highlightedDigit: number | null;
  lockedDigit: number | null;
  pencilMode: boolean;
  onDigitTap: (digit: number) => void;
  onDigitLongPress: (digit: number) => void;
  onEraseTap: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function NumberPad({
  remainingCounts,
  highlightedDigit,
  lockedDigit,
  pencilMode,
  onDigitTap,
  onDigitLongPress,
  onEraseTap,
}: NumberPadProps) {
  const holdTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const clearHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  return (
    <div className={`numpad-wrap ${pencilMode ? 'numpad-wrap--pencil' : ''}`}>
      <div className="numpad-status" aria-live="polite">
        {lockedDigit !== null ? (
          <span className="pad-badge pad-badge--lock">
            <LockIcon className="pad-badge-icon" />
            Locked {lockedDigit} {pencilMode ? '• Notes' : '• Tap squares to place'}
          </span>
        ) : pencilMode ? (
          <span className="pad-badge pad-badge--pencil">Notes mode — tap numbers to add candidates</span>
        ) : null}
      </div>

      <div className="numpad" role="group" aria-label="Number pad">
        {DIGITS.map((d) => {
          const remaining = remainingCounts[d] ?? 0;
          const isLocked = lockedDigit === d;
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
              onPointerDown={() => {
                longPressedRef.current = false;
                clearHold();
                holdTimerRef.current = window.setTimeout(() => {
                  longPressedRef.current = true;
                  onDigitLongPress(d);
                }, 380);
              }}
              onPointerUp={clearHold}
              onPointerLeave={clearHold}
              onPointerCancel={clearHold}
              onContextMenu={(e) => {
                e.preventDefault();
                clearHold();
                onDigitLongPress(d);
              }}
              onClick={() => {
                if (longPressedRef.current) {
                  longPressedRef.current = false;
                  return;
                }
                onDigitTap(d);
              }}
              aria-label={`Digit ${d}, ${remaining} remaining${isLocked ? ', locked for repeated entry' : ''}`}
              aria-pressed={isHighlighted}
            >
              {isLocked && (
                <span className="numpad-lock-pip" aria-hidden="true">
                  <LockIcon className="numpad-lock-svg" />
                </span>
              )}
              <span className="numpad-digit">{d}</span>
              <span className="numpad-count">{remaining}</span>
            </button>
          );
        })}

        <button
          type="button"
          className="numpad-btn numpad-btn--erase"
          onClick={onEraseTap}
          aria-label="Erase selected square"
        >
          <span className="numpad-digit numpad-digit--x">X</span>
        </button>
      </div>
    </div>
  );
}
