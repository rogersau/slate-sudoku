import { useEffect, useRef, useState } from 'react';
import { HintIcon, PencilIcon, RestartIcon, UndoIcon } from './Icons';

interface BottomBarProps {
  pencilMode: boolean;
  canUndo: boolean;
  hasActiveHint: boolean;
  onTogglePencil: () => void;
  onHintTap: () => void;
  onUndo: () => void;
  onRestart: () => void;
  onNewPuzzle: () => void;
  onAutoFillCandidates: () => void;
  onClearNotes: () => void;
  onCopyPuzzle: () => void;
}

export function BottomBar({
  pencilMode,
  canUndo,
  hasActiveHint,
  onTogglePencil,
  onHintTap,
  onUndo,
  onRestart,
  onNewPuzzle,
  onAutoFillCandidates,
  onClearNotes,
  onCopyPuzzle,
}: BottomBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  return (
    <footer className="bottom-bar">
      <div className="bottom-bar__menu-anchor" ref={menuRef}>
        <button
          type="button"
          className={`tool-btn ${menuOpen ? 'tool-btn--active' : ''}`}
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Board actions & restart"
          aria-expanded={menuOpen}
        >
          <RestartIcon className="tool-icon" />
        </button>

        {menuOpen && (
          <div className="action-popover" role="menu">
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMenuOpen(false);
                onNewPuzzle();
              }}
            >
              New puzzle (same tier)
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMenuOpen(false);
                onAutoFillCandidates();
              }}
            >
              Auto-fill all candidates
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMenuOpen(false);
                onClearNotes();
              }}
            >
              Clear all pencil marks
            </button>
            <button
              type="button"
              className="popover-item"
              onClick={() => {
                setMenuOpen(false);
                onCopyPuzzle();
              }}
            >
              Copy puzzle string
            </button>
            <div className="popover-divider" />
            <button
              type="button"
              className="popover-item popover-item--danger"
              onClick={() => {
                setMenuOpen(false);
                onRestart();
              }}
            >
              Restart this puzzle
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className={`tool-btn ${hasActiveHint ? 'tool-btn--active' : ''}`}
        onClick={onHintTap}
        aria-label={hasActiveHint ? 'Apply logical hint' : 'Show logical hint'}
      >
        <HintIcon className="tool-icon" />
      </button>

      <button
        type="button"
        className={`tool-btn ${pencilMode ? 'tool-btn--active' : ''}`}
        onClick={onTogglePencil}
        aria-label="Toggle pencil notes"
        aria-pressed={pencilMode}
      >
        <PencilIcon className="tool-icon" />
      </button>

      <button
        type="button"
        className="tool-btn"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label="Undo move"
      >
        <UndoIcon className="tool-icon" />
      </button>
    </footer>
  );
}
