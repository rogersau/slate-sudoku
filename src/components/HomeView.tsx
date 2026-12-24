import { useEffect, useState } from 'react';
import { ACADEMY_LESSONS } from '../academy/lessons';
import {
  DIFFICULTY_META,
  DIFFICULTY_ORDER,
  getDailyTierForDate,
  type DifficultyTier,
} from '../engine';
import type { ActiveGame, StatsMap } from '../types/game';
import { formatTimerClock } from '../utils/formatTime';
import { CheckIcon, CloseIcon, GearIcon } from './Icons';

interface HomeViewProps {
  savedMainGame: ActiveGame | null;
  savedDailyGame: ActiveGame | null;
  lastDifficulty: DifficultyTier | null;
  stats: StatsMap;
  todayStr: string;
  dailyCompleted: string[];
  masteredLessonsCount: number;
  generatingTier: DifficultyTier | 'daily' | null;
  onResumeMainGame: () => void;
  onStartDifficulty: (tier: DifficultyTier) => void;
  onStartDaily: () => void;
  onImportPuzzle: (raw: string) => { ok: true } | { ok: false; error: string };
  onOpenAcademy: () => void;
  onOpenSettings: () => void;
  onModalStateChange: (open: boolean) => void;
}

export function HomeView({
  savedMainGame,
  savedDailyGame,
  lastDifficulty,
  stats,
  todayStr,
  dailyCompleted,
  masteredLessonsCount,
  generatingTier,
  onResumeMainGame,
  onStartDifficulty,
  onStartDaily,
  onImportPuzzle,
  onOpenAcademy,
  onOpenSettings,
  onModalStateChange,
}: HomeViewProps) {
  const [showStats, setShowStats] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [pendingReplaceTier, setPendingReplaceTier] = useState<DifficultyTier | null>(null);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const anyModalOpen = showStats || showImport || pendingReplaceTier !== null;

  useEffect(() => {
    onModalStateChange(anyModalOpen);
  }, [anyModalOpen, onModalStateChange]);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowStats(false);
        setShowImport(false);
        setPendingReplaceTier(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [anyModalOpen]);

  const isDailyDone = dailyCompleted.includes(todayStr);
  const dailyInProgress = Boolean(
    savedDailyGame && savedDailyGame.id === `daily-${todayStr}` && !savedDailyGame.completed
  );
  const todayTier = getDailyTierForDate(todayStr);

  const hasMainProgress = Boolean(
    savedMainGame &&
      !savedMainGame.completed &&
      (savedMainGame.elapsedSeconds > 10 || savedMainGame.undoStack.length > 0)
  );

  const handleDifficultyClick = (tier: DifficultyTier) => {
    if (hasMainProgress) {
      setPendingReplaceTier(tier);
    } else {
      onStartDifficulty(tier);
    }
  };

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
        <h1 className="brand-title">Slate Sudoku</h1>
        <button
          type="button"
          className="header-icon-btn"
          onClick={onOpenSettings}
          aria-label="Settings"
        >
          <GearIcon className="icon-md" />
        </button>
      </header>

      <main className="home-scroll">
        {savedMainGame && !savedMainGame.completed && (
          <button
            type="button"
            className="continue-card"
            onClick={onResumeMainGame}
          >
            <div className="continue-card__left">
              <span className="continue-eyebrow">Continue</span>
              <span className="continue-title">
                {DIFFICULTY_META[savedMainGame.tier].label}
              </span>
            </div>
            <div className="continue-card__right">
              <span className="continue-time">
                {formatTimerClock(savedMainGame.elapsedSeconds)}
              </span>
              <span className="continue-cta">→</span>
            </div>
          </button>
        )}

        <div className="home-section-label">New game</div>

        <div className="difficulty-list" role="list">
          {DIFFICULTY_ORDER.map((tierId) => {
            const meta = DIFFICULTY_META[tierId];
            const isLoading = generatingTier === tierId;
            const isRecent = lastDifficulty === tierId;

            return (
              <button
                key={tierId}
                type="button"
                className={`difficulty-row ${isRecent ? 'difficulty-row--recent' : ''}`}
                disabled={generatingTier !== null}
                onClick={() => handleDifficultyClick(tierId)}
              >
                <span className="difficulty-row__name">{meta.label}</span>
                {isLoading ? (
                  <span className="tier-spinner" />
                ) : (
                  <span className="difficulty-row__chevron">›</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="home-divider" />

        <div className="home-secondary-list">
          <button
            type="button"
            className="home-action-row"
            onClick={onStartDaily}
            disabled={generatingTier !== null}
          >
            <span className="home-action-row__title">Today’s puzzle</span>
            <span className="home-action-row__right">
              {generatingTier === 'daily' ? (
                <span className="tier-spinner" />
              ) : isDailyDone ? (
                <span className="home-done-tag">
                  <CheckIcon className="icon-xs" /> Solved
                </span>
              ) : (
                <>
                  <span className="home-action-row__meta">
                    {dailyInProgress ? 'Resume' : DIFFICULTY_META[todayTier].label}
                  </span>
                  <span className="difficulty-row__chevron">›</span>
                </>
              )}
            </span>
          </button>

          <button type="button" className="home-action-row" onClick={onOpenAcademy}>
            <span className="home-action-row__title">Learn techniques</span>
            <span className="home-action-row__right">
              <span className="home-action-row__meta">
                {masteredLessonsCount}/{ACADEMY_LESSONS.length}
              </span>
              <span className="difficulty-row__chevron">›</span>
            </span>
          </button>
        </div>

        <div className="home-footer-links">
          <button type="button" className="text-link-btn" onClick={() => setShowStats(true)}>
            Statistics
          </button>
          <span className="footer-dot" aria-hidden="true">·</span>
          <button
            type="button"
            className="text-link-btn"
            onClick={() => {
              setImportError(null);
              setShowImport(true);
            }}
          >
            Import
          </button>
        </div>
      </main>

      {/* Replace Unfinished Game Confirmation */}
      {pendingReplaceTier && (
        <div
          className="sheet-backdrop sheet-backdrop--center"
          onClick={() => setPendingReplaceTier(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Start new game"
        >
          <div className="confirm-card" onClick={(e) => e.stopPropagation()}>
            <h2 className="confirm-title">Replace current game?</h2>
            <p className="confirm-body">
              You have an unfinished{' '}
              <strong>{DIFFICULTY_META[savedMainGame!.tier].label}</strong> puzzle (
              {formatTimerClock(savedMainGame!.elapsedSeconds)}). Starting{' '}
              <strong>{DIFFICULTY_META[pendingReplaceTier].label}</strong> will replace it.
            </p>
            <div className="win-actions">
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  const t = pendingReplaceTier;
                  setPendingReplaceTier(null);
                  onStartDifficulty(t);
                }}
              >
                Start {DIFFICULTY_META[pendingReplaceTier].label}
              </button>
              <button
                type="button"
                className="ghost-btn"
                onClick={() => setPendingReplaceTier(null)}
              >
                Keep current game
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Statistics & Difficulty Guide Modal */}
      {showStats && (
        <div
          className="sheet-backdrop"
          onClick={() => setShowStats(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Statistics"
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h2 className="sheet-title">Statistics</h2>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setShowStats(false)}
                aria-label="Close"
              >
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
                    <div key={t} className="stats-row-group">
                      <div className="stats-row">
                        <span className="stats-tier">{DIFFICULTY_META[t].label}</span>
                        <span>
                          {s.won}/{s.played}
                        </span>
                        <span>
                          {s.bestSeconds !== null ? formatTimerClock(s.bestSeconds) : '—'}
                        </span>
                        <span>{avg !== null ? formatTimerClock(avg) : '—'}</span>
                      </div>
                      <div className="stats-tier-desc">
                        {DIFFICULTY_META[t].tagline} ({DIFFICULTY_META[t].seRange})
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import 81-Char Puzzle Modal */}
      {showImport && (
        <div
          className="sheet-backdrop"
          onClick={() => setShowImport(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Import Sudoku puzzle"
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h2 className="sheet-title">Import Sudoku</h2>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setShowImport(false)}
                aria-label="Close"
              >
                <CloseIcon className="icon-sm" />
              </button>
            </div>
            <div className="sheet-body">
              <p className="section-hint">
                Paste an 81-character puzzle using <code>0</code> or <code>.</code> for empty
                squares. Your current saved game stays untouched.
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
                Grade &amp; Play
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
