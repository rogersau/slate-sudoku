import { useState } from 'react';
import { DIFFICULTY_META, DIFFICULTY_ORDER, type DifficultyTier } from '../engine';
import type { ActiveGame, StatsMap } from '../types/game';
import { formatTimerClock, formatTimerCompact } from '../utils/formatTime';
import {
  AcademyIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  CloseIcon,
  ImportIcon,
  PaletteIcon,
} from './Icons';
import { ACADEMY_LESSONS } from '../academy/lessons';

interface HomeViewProps {
  activeGame: ActiveGame | null;
  stats: StatsMap;
  todayStr: string;
  dailyCompleted: string[];
  masteredLessonsCount: number;
  generatingTier: DifficultyTier | 'daily' | null;
  onResumeGame: () => void;
  onStartDifficulty: (tier: DifficultyTier) => void;
  onStartDaily: () => void;
  onImportPuzzle: (raw: string) => { ok: true } | { ok: false; error: string };
  onOpenAcademy: () => void;
  onOpenSettings: () => void;
}

export function HomeView({
  activeGame,
  stats,
  todayStr,
  dailyCompleted,
  masteredLessonsCount,
  generatingTier,
  onResumeGame,
  onStartDifficulty,
  onStartDaily,
  onImportPuzzle,
  onOpenAcademy,
  onOpenSettings,
}: HomeViewProps) {
  const [showStats, setShowStats] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const isDailyDone = dailyCompleted.includes(todayStr);

  const progressCount = activeGame
    ? activeGame.values.filter((v) => v !== 0).length
    : 0;

  const handleImportSubmit = () => {
    const res = onImportPuzzle(importText.trim());
    if (!res.ok) {
      setImportError(res.error);
    } else {
      setImportError(null);
      setImportText('');
      setShowImport(false);
    }
  };

  return (
    <div className="home-view">
      <header className="home-header">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div>
            <h1 className="brand-title">Slate Sudoku</h1>
            <p className="brand-sub">Logic-graded • Zero ads • Offline PWA</p>
          </div>
        </div>

        <div className="home-header-actions">
          <button
            type="button"
            className="header-icon-btn"
            onClick={onOpenAcademy}
            aria-label="Technique Academy"
          >
            <AcademyIcon className="icon-md" />
          </button>
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => setShowStats(true)}
            aria-label="Statistics"
          >
            <ChartIcon className="icon-md" />
          </button>
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => {
              setImportError(null);
              setShowImport(true);
            }}
            aria-label="Import puzzle"
          >
            <ImportIcon className="icon-md" />
          </button>
          <button
            type="button"
            className="header-icon-btn"
            onClick={onOpenSettings}
            aria-label="Theme and display settings"
          >
            <PaletteIcon className="icon-md" />
          </button>
        </div>
      </header>

      <main className="home-scroll">
        {activeGame && !activeGame.completed && (
          <button
            type="button"
            className="continue-card"
            onClick={onResumeGame}
          >
            <div className="continue-card__left">
              <span className="continue-eyebrow">Continue Game</span>
              <span className="continue-title">
                {DIFFICULTY_META[activeGame.tier].label}
                {activeGame.source === 'daily' ? ' • Daily' : ''}
              </span>
              <span className="continue-meta">
                {progressCount}/81 filled • {formatTimerCompact(activeGame.elapsedSeconds)}
              </span>
            </div>
            <span className="continue-cta">Resume →</span>
          </button>
        )}

        <button
          type="button"
          className="daily-card"
          onClick={onStartDaily}
          disabled={generatingTier !== null}
        >
          <div className="daily-card__icon">
            {isDailyDone ? <CheckIcon className="icon-md" /> : <CalendarIcon className="icon-md" />}
          </div>
          <div className="daily-card__copy">
            <span className="daily-card__title">
              Daily Challenge {isDailyDone ? '• Solved' : ''}
            </span>
            <span className="daily-card__sub">
              {todayStr} • Extreme / Diabolical (Inhuman on Sundays)
            </span>
          </div>
          <span className="daily-card__go">
            {generatingTier === 'daily' ? '…' : 'Play'}
          </span>
        </button>

        <button
          type="button"
          className="daily-card academy-entry-card"
          onClick={onOpenAcademy}
        >
          <div className="daily-card__icon">
            <AcademyIcon className="icon-md" />
          </div>
          <div className="daily-card__copy">
            <span className="daily-card__title">
              Technique Academy • {masteredLessonsCount}/{ACADEMY_LESSONS.length}
            </span>
            <span className="daily-card__sub">
              Interactive proofs &amp; drills: X-Wing, XY-Wing, Coloring, Chains &amp; more
            </span>
          </div>
          <span className="daily-card__go">Learn</span>
        </button>

        <div className="tier-list-header">
          <span>Select Difficulty</span>
          <span className="tier-list-hint">Graded by human techniques</span>
        </div>

        <div className="tier-list">
          {DIFFICULTY_ORDER.map((tierId) => {
            const meta = DIFFICULTY_META[tierId];
            const tierStat = stats[tierId];
            const isLoading = generatingTier === tierId;
            const isUpper = tierId === 'diabolical' || tierId === 'inhuman';

            return (
              <button
                key={tierId}
                type="button"
                className={`tier-card ${isUpper ? 'tier-card--upper' : ''}`}
                disabled={generatingTier !== null}
                onClick={() => onStartDifficulty(tierId)}
              >
                <div className="tier-card__main">
                  <div className="tier-card__top">
                    <span className="tier-card__name">{meta.label}</span>
                    <span className="tier-card__se">{meta.seRange}</span>
                  </div>
                  <div className="tier-card__tagline">{meta.tagline}</div>
                </div>
                <div className="tier-card__right">
                  {isLoading ? (
                    <span className="tier-spinner" />
                  ) : (
                    <>
                      <div className="tier-pips" aria-hidden="true">
                        {Array.from({ length: 7 }, (_, i) => (
                          <span
                            key={i}
                            className={`tier-pip ${i < meta.accentLevel ? 'tier-pip--on' : ''}`}
                          />
                        ))}
                      </div>
                      {tierStat.won > 0 && (
                        <span className="tier-stat-mini">
                          {tierStat.won} solved
                          {tierStat.bestSeconds !== null
                            ? ` • ${formatTimerCompact(tierStat.bestSeconds)}`
                            : ''}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {/* Stats Modal */}
      {showStats && (
        <div className="sheet-backdrop" onClick={() => setShowStats(false)} role="dialog" aria-modal="true" aria-label="Statistics">
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h2 className="sheet-title">Statistics</h2>
              <button type="button" className="icon-close-btn" onClick={() => setShowStats(false)} aria-label="Close">
                <CloseIcon className="icon-sm" />
              </button>
            </div>
            <div className="sheet-body">
              <div className="stats-table">
                <div className="stats-row stats-row--head">
                  <span>Tier</span>
                  <span>Solved</span>
                  <span>Best</span>
                  <span>Avg</span>
                </div>
                {DIFFICULTY_ORDER.map((t) => {
                  const s = stats[t];
                  const avg = s.won > 0 ? Math.round(s.totalSeconds / s.won) : null;
                  return (
                    <div key={t} className="stats-row">
                      <span className="stats-tier">{DIFFICULTY_META[t].label}</span>
                      <span>
                        {s.won}/{s.played}
                      </span>
                      <span>{s.bestSeconds !== null ? formatTimerClock(s.bestSeconds) : '—'}</span>
                      <span>{avg !== null ? formatTimerClock(avg) : '—'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Puzzle Modal */}
      {showImport && (
        <div className="sheet-backdrop" onClick={() => setShowImport(false)} role="dialog" aria-modal="true" aria-label="Import Sudoku puzzle">
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h2 className="sheet-title">Import 81-Char Sudoku</h2>
              <button type="button" className="icon-close-btn" onClick={() => setShowImport(false)} aria-label="Close">
                <CloseIcon className="icon-sm" />
              </button>
            </div>
            <div className="sheet-body">
              <p className="section-hint">
                Paste any 81-character Sudoku string (use <code>0</code> or <code>.</code> for blank cells). Slate Sudoku will verify uniqueness and grade its exact logical difficulty.
              </p>
              <textarea
                className="import-textarea"
                rows={4}
                placeholder="800000000003600000070090200050007000000045700000100030001000068008500010090000400"
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  setImportError(null);
                }}
              />
              {importError && <div className="import-error">{importError}</div>}
              <button
                type="button"
                className="primary-btn"
                onClick={handleImportSubmit}
                disabled={importText.trim().length < 81}
              >
                Validate, Grade &amp; Play
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
