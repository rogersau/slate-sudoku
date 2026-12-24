import { useEffect } from 'react';
import { THEME_LIST } from '../themes';
import type { EliminationContrast, EliminationScope, GameSettings } from '../types/game';
import { CheckIcon, CloseIcon } from './Icons';

interface ThemeDisplaySheetProps {
  open: boolean;
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}

const SCOPE_OPTIONS: Array<{ id: EliminationScope; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'row-col', label: 'Lines' },
  { id: 'row-col-box', label: 'Lines + boxes' },
];

const CONTRAST_OPTIONS: Array<{ id: EliminationContrast; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'strong', label: 'Strong' },
];

// Tiny 4x4 preview board (with a placed "4" at (0,0) and (2,2)) so players immediately see shading contrast!
const PREVIEW_CELLS = [
  { r: 0, c: 0, v: 4 }, { r: 0, c: 1, v: 0 }, { r: 0, c: 2, v: 0 }, { r: 0, c: 3, v: 0 },
  { r: 1, c: 0, v: 0 }, { r: 1, c: 1, v: 0 }, { r: 1, c: 2, v: 0 }, { r: 1, c: 3, v: 0 },
  { r: 2, c: 0, v: 0 }, { r: 2, c: 1, v: 0 }, { r: 2, c: 2, v: 4 }, { r: 2, c: 3, v: 0 },
];

export function ThemeDisplaySheet({
  open,
  settings,
  onUpdate,
  onClose,
}: ThemeDisplaySheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="sheet-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2 className="sheet-title">Settings</h2>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <CloseIcon className="icon-sm" />
          </button>
        </div>

        <div className="sheet-body">
          {/* Group 1: Appearance */}
          <section className="sheet-section">
            <div className="section-label">Appearance</div>

            <div className="theme-grid">
              {THEME_LIST.map((t) => {
                const active = settings.themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-chip ${active ? 'theme-chip--active' : ''}`}
                    onClick={() => onUpdate({ themeId: t.id })}
                  >
                    <span
                      className="theme-swatch"
                      style={{
                        backgroundColor: t.swatchBg,
                        borderColor: t.swatchAccent,
                      }}
                    >
                      <span
                        className="theme-swatch-dot"
                        style={{ backgroundColor: t.swatchAccent }}
                      />
                    </span>
                    <span className="theme-name">{t.name}</span>
                    {active && <CheckIcon className="theme-check" />}
                  </button>
                );
              })}
            </div>

            <div className="shading-preview-card" data-elim-contrast={settings.eliminationContrast}>
              <div className="shading-preview-copy">
                <div className="toggle-label">Shade blocked cells</div>
                <div className="toggle-desc">Darkens impossible spots when highlighting a number.</div>
              </div>
              <div className="mini-preview-grid" aria-hidden="true">
                {PREVIEW_CELLS.map((cell, i) => {
                  const inLine = cell.r === 0 || cell.c === 0 || cell.r === 2 || cell.c === 2;
                  const inBox = cell.r < 2 && cell.c < 2;
                  let cls = 'mini-cell';
                  if (settings.eliminationScope !== 'off') {
                    if (inLine) cls += ' cell--elim-line';
                    else if (settings.eliminationScope === 'row-col-box' && inBox) cls += ' cell--elim-box';
                    else if (cell.v === 0) cls += ' cell--elim-open';
                  }
                  return (
                    <span key={i} className={cls}>
                      {cell.v ? <span className="mini-cell-digit">{cell.v}</span> : null}
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="segmented-control">
              {SCOPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`seg-btn ${settings.eliminationScope === opt.id ? 'seg-btn--active' : ''}`}
                  onClick={() => onUpdate({ eliminationScope: opt.id })}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {settings.eliminationScope !== 'off' && (
              <div className="segmented-control segmented-control--two">
                {CONTRAST_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`seg-btn ${settings.eliminationContrast === opt.id ? 'seg-btn--active' : ''}`}
                    onClick={() => onUpdate({ eliminationContrast: opt.id })}
                  >
                    {opt.label} contrast
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Group 2: Playing */}
          <section className="sheet-section">
            <div className="section-label">Playing</div>
            <div className="toggle-list">
              <ToggleRow
                label="Auto-clear notes"
                description="Remove a placed digit from matching row, column, and box notes"
                checked={settings.autoClearNotes}
                onChange={(v) => onUpdate({ autoClearNotes: v })}
              />
              <ToggleRow
                label="Show duplicates"
                description="Flag matching digits in the same row, column, or box"
                checked={settings.showConflicts}
                onChange={(v) => onUpdate({ showConflicts: v })}
              />
              <ToggleRow
                label="Check mistakes"
                description="Highlight entries that disagree with the puzzle’s solution"
                checked={settings.checkMistakes}
                onChange={(v) => onUpdate({ checkMistakes: v })}
              />
              <ToggleRow
                label="Show timer"
                description="Display elapsed time in the game header"
                checked={settings.showTimer}
                onChange={(v) => onUpdate({ showTimer: v })}
              />
              <ToggleRow
                label="Tap number to lock"
                description="Single-tap a keypad digit to lock repeated entry (otherwise long-press)"
                checked={settings.tapToLockDigit}
                onChange={(v) => onUpdate({ tapToLockDigit: v })}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <label className="toggle-row">
      <span className="toggle-copy">
        <span className="toggle-label">{label}</span>
        <span className="toggle-desc">{description}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`switch ${checked ? 'switch--on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </label>
  );
}
