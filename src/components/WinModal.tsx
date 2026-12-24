import { DIFFICULTY_META, DIFFICULTY_ORDER, type DifficultyTier } from '../engine';
import type { ActiveGame, TierStats } from '../types/game';
import { formatTimerClock } from '../utils/formatTime';

interface WinModalProps {
  game: ActiveGame;
  tierStats: TierStats;
  onPlaySameTier: () => void;
  onPlayNextTier: (nextTier: DifficultyTier) => void;
  onGoHome: () => void;
}

export function WinModal({
  game,
  tierStats,
  onPlaySameTier,
  onPlayNextTier,
  onGoHome,
}: WinModalProps) {
  if (!game.completed) return null;

  const meta = DIFFICULTY_META[game.tier];
  const idx = DIFFICULTY_ORDER.indexOf(game.tier);
  const nextTier = idx < DIFFICULTY_ORDER.length - 1 ? DIFFICULTY_ORDER[idx + 1]! : null;
  const isPersonalBest =
    tierStats.bestSeconds !== null && game.elapsedSeconds <= tierStats.bestSeconds;

  return (
    <div className="sheet-backdrop sheet-backdrop--center" role="dialog" aria-modal="true" aria-label="Puzzle solved">
      <div className="win-card">
        <div className="win-badge">{meta.label} Cleared</div>
        <h2 className="win-time">{formatTimerClock(game.elapsedSeconds)}</h2>
        {isPersonalBest && <div className="win-pb">New Personal Best</div>}

        <div className="win-meta-grid">
          <div className="win-meta-item">
            <span className="win-meta-label">Hardest Logic</span>
            <span className="win-meta-value">{game.grade.hardestTechniqueName}</span>
          </div>
          <div className="win-meta-item">
            <span className="win-meta-label">Rating</span>
            <span className="win-meta-value">SE {game.grade.seEstimate.toFixed(1)}</span>
          </div>
          <div className="win-meta-item">
            <span className="win-meta-label">Hints Used</span>
            <span className="win-meta-value">{game.hintsUsed}</span>
          </div>
          <div className="win-meta-item">
            <span className="win-meta-label">Streak</span>
            <span className="win-meta-value">{tierStats.currentStreak}</span>
          </div>
        </div>

        <div className="win-actions">
          <button type="button" className="primary-btn" onClick={onPlaySameTier}>
            New {meta.label} Puzzle
          </button>
          {nextTier && (
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onPlayNextTier(nextTier)}
            >
              Step up to {DIFFICULTY_META[nextTier].label} →
            </button>
          )}
          <button type="button" className="ghost-btn" onClick={onGoHome}>
            Back to Difficulties
          </button>
        </div>
      </div>
    </div>
  );
}
