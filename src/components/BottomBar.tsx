import { useEffect, useRef, useState } from 'react';
import type { HintStage } from '../types/game';
import { HintIcon, MoreIcon, PencilIcon, UndoIcon } from './Icons';

interface BottomBarProps {
  pencilMode: boolean;
  canUndo: boolean;
  hintStage: HintStage | null;
  hasProgress: boolean;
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
  hintStage,
  hasProgress,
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
  const [confirmAction, setConfirmAction] = useState<'restart' | 'new' | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) {
      setConfirmAction(null);
      return;
    }
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const hintLabel =
    hintStage === null
      ? 'Get a hint'
      : hintStage < 3
      ? 'Show next hint step'
      : 'Close hint';

  return (
    <footer className="bottom-bar">
      <div className="bottom-bar__menu-anchor" ref={menuRef}>
        <button
          type="button"
          className={`tool-btn ${menuOpen ? 'tool-btn--active' : ''}`}
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="More actions"
          aria-expanded={menuOpen}
        >
          <MoreIcon className="tool-icon" />
        </button>

        {menuOpen && (
          <div className="action-popover" role="menu">
            <button
              type="button"
              role="menuitem"
              className="popover-item"
              onClick={() => {
                setMenuOpen(false);
                onAutoFillCandidates();
              }}
            >
              Auto-fill notes
            </button>
            <button
              type="button"
              role="menuitem"
              className="popover-item"
              onClick={() => {
                setMenuOpen(false);
                onClearNotes();
              }}
            >
              Clear all notes
            </button>
            <button
              type="button"
              role="menuitem"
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
              role="menuitem"
              className={`popover-item ${confirmAction === 'new' ? 'popover-item--confirm' : ''}`}
              onClick={() => {
                if (hasProgress && confirmAction !== 'new') {
                  setConfirmAction('new');
                  return;
                }
                setMenuOpen(false);
                onNewPuzzle();
              }}
            >
              {confirmAction === 'new' ? 'Tap again to start new puzzle' : 'New puzzle (same tier)'}
            </button>
            <button
              type="button"
              role="menuitem"
              className={`popover-item popover-item--danger ${confirmAction === 'restart' ? 'popover-item--confirm' : ''}`}
              onClick={() => {
                if (hasProgress && confirmAction !== 'restart') {
                  setConfirmAction('restart');
                  return;
                }
                setMenuOpen(false);
                onRestart();
              }}
            >
              {confirmAction === 'restart' ? 'Tap again to restart puzzle' : 'Restart this puzzle'}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        className={`tool-btn ${hintStage !== null ? 'tool-btn--active' : ''}`}
        onClick={onHintTap}
        aria-label={hintLabel}
        aria-pressed={hintStage !== null}
      >
        <HintIcon className="tool-icon" />
      </button>

      <button
        type="button"
        className={`tool-btn ${pencilMode ? 'tool-btn--active' : ''}`}
        onClick={onTogglePencil}
        aria-label="Toggle notes mode"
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
