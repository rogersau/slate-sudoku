import { THEME_LIST } from '../themes';
import type { EliminationDepth, EliminationScope, GameSettings } from '../types/game';
import { CheckIcon, CloseIcon } from './Icons';

interface ThemeDisplaySheetProps {
  open: boolean;
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}

const SCOPE_OPTIONS: Array<{ id: EliminationScope; label: string }> = [
  { id: 'row-col', label: 'Rows & Cols' },
  { id: 'row-col-box', label: '+ 3×3 Boxes' },
  { id: 'off', label: 'Off' },
];

const DEPTH_OPTIONS: Array<{ id: EliminationDepth; label: string }> = [
  { id: 'subtle', label: 'Subtle' },
  { id: 'medium', label: 'Medium' },
  { id: 'deep', label: 'Deep' },
];

export function ThemeDisplaySheet({
  open,
  settings,
  onUpdate,
  onClose,
}: ThemeDisplaySheetProps) {
  if (!open) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Appearance and display settings">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h2 className="sheet-title">Appearance &amp; Assist</h2>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close settings">
            <CloseIcon className="icon-sm" />
          </button>
        </div>

        <div className="sheet-body">
          {/* Themes */}
          <section className="sheet-section">
            <div className="section-label">Theme</div>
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
          </section>

          {/* Elimination Shading (Signature feature) */}
          <section className="sheet-section">
            <div className="section-label">Elimination Shading</div>
            <p className="section-hint">
              Darkens rows &amp; columns blocked by the highlighted number so open spots stand out.
            </p>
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
              <div className="segmented-control segmented-control--sub">
                {DEPTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`seg-btn ${settings.eliminationDepth === opt.id ? 'seg-btn--active' : ''}`}
                    onClick={() => onUpdate({ eliminationDepth: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Gameplay helpers */}
          <section className="sheet-section">
            <div className="section-label">Gameplay Helpers</div>
            <div className="toggle-list">
              <ToggleRow
                label="Dim other numbers"
                description="Softens non-matching digits when a number is highlighted"
                checked={settings.dimOtherDigits}
                onChange={(v) => onUpdate({ dimOtherDigits: v })}
              />
              <ToggleRow
                label="Highlight matching notes"
                description="Accent matching pencil marks for scanning Fish & Wings"
                checked={settings.highlightMatchingNotes}
                onChange={(v) => onUpdate({ highlightMatchingNotes: v })}
              />
              <ToggleRow
                label="Auto-clear pencil marks"
                description="Remove placed digit from row, column & box notes"
                checked={settings.autoClearNotes}
                onChange={(v) => onUpdate({ autoClearNotes: v })}
              />
              <ToggleRow
                label="Show peer conflicts"
                description="Flag duplicate digits in the same row, column, or box"
                checked={settings.showConflicts}
                onChange={(v) => onUpdate({ showConflicts: v })}
              />
              <ToggleRow
                label="Check against solution"
                description="Immediately highlight any entry that disagrees with the answer"
                checked={settings.checkMistakes}
                onChange={(v) => onUpdate({ checkMistakes: v })}
              />
              <ToggleRow
                label="Lock digit-first entry"
                description="Tapping a pad digit always locks it for multi-cell tap entry"
                checked={settings.digitFirstLock}
                onChange={(v) => onUpdate({ digitFirstLock: v })}
              />
              <ToggleRow
                label="Show timer & tier badge"
                description="Display elapsed time and difficulty in the header"
                checked={settings.showTimer}
                onChange={(v) => onUpdate({ showTimer: v })}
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
