import { useState } from 'react';
import { DIFFICULTY_META } from './engine';
import { BottomBar } from './components/BottomBar';
import { HomeView } from './components/HomeView';
import { BackIcon, CloseIcon, PaletteIcon } from './components/Icons';
import { NumberPad } from './components/NumberPad';
import { SudokuBoard } from './components/SudokuBoard';
import { ThemeDisplaySheet } from './components/ThemeDisplaySheet';
import { WinModal } from './components/WinModal';
import { getTodayDateString, useSudokuGame } from './state/useSudokuGame';
import { formatTimerCompact } from './utils/formatTime';

export function App() {
  const {
    screen,
    setScreen,
    game,
    settings,
    updateSettings,
    stats,
    dailyCompleted,
    selectedCell,
    highlightedDigit,
    lockedTool,
    pencilMode,
    setPencilMode,
    paused,
    setPaused,
    generatingTier,
    activeHint,
    setActiveHint,
    toast,
    showToast,
    remainingCounts,
    conflictCells,
    startNewGame,
    startDailyGame,
    startImportedGame,
    handleCellTap,
    handleDigitTap,
    handleEraseTap,
    handleUndo,
    handleRestartPuzzle,
    handleAutoFillCandidates,
    handleClearNotes,
    handleHintTap,
    applyActiveHint,
  } = useSudokuGame();

  const [displaySheetOpen, setDisplaySheetOpen] = useState(false);

  const handleCopyPuzzle = async () => {
    if (!game) return;
    try {
      await navigator.clipboard.writeText(game.puzzle);
      showToast('Copied 81-char puzzle string');
    } catch {
      showToast('Clipboard unavailable');
    }
  };

  return (
    <div className="app-shell">
      {screen === 'home' || !game ? (
        <HomeView
          activeGame={game}
          stats={stats}
          todayStr={getTodayDateString()}
          dailyCompleted={dailyCompleted}
          generatingTier={generatingTier}
          onResumeGame={() => setScreen('game')}
          onStartDifficulty={startNewGame}
          onStartDaily={startDailyGame}
          onImportPuzzle={startImportedGame}
          onOpenSettings={() => setDisplaySheetOpen(true)}
        />
      ) : (
        <div className="game-view">
          {/* Minimalist Top Bar matching the screenshot: Back | Timer | Palette */}
          <header className="top-bar">
            <button
              type="button"
              className="top-bar-btn"
              onClick={() => {
                setActiveHint(null);
                setScreen('home');
              }}
              aria-label="Back to difficulty menu"
            >
              <BackIcon className="top-bar-icon" />
            </button>

            <button
              type="button"
              className="timer-cluster"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Resume timer' : 'Pause timer'}
            >
              {settings.showTimer ? (
                <>
                  <span className="timer-value">
                    {paused ? 'PAUSED' : formatTimerCompact(game.elapsedSeconds)}
                  </span>
                  {settings.showDifficultyBadge && (
                    <span className="tier-pill">
                      {DIFFICULTY_META[game.tier].label.toUpperCase()}
                      {game.source === 'daily' ? ' • DAILY' : ''}
                    </span>
                  )}
                </>
              ) : (
                <span className="tier-pill tier-pill--solo">
                  {DIFFICULTY_META[game.tier].label.toUpperCase()}
                </span>
              )}
            </button>

            <button
              type="button"
              className="top-bar-btn"
              onClick={() => setDisplaySheetOpen(true)}
              aria-label="Themes and display settings"
            >
              <PaletteIcon className="top-bar-icon" />
            </button>
          </header>

          {/* Main 9x9 Borderless Floating Board */}
          <main className="board-stage">
            <SudokuBoard
              game={game}
              settings={settings}
              selectedCell={selectedCell}
              highlightedDigit={highlightedDigit}
              conflictCells={conflictCells}
              activeHint={activeHint}
              paused={paused}
              onCellTap={handleCellTap}
              onResume={() => setPaused(false)}
            />
          </main>

          {/* Smart Logical Hint Banner (only visible when requested) */}
          {activeHint && (
            <div className={`hint-banner ${activeHint.isErrorWarning ? 'hint-banner--error' : ''}`}>
              <div className="hint-banner__copy">
                <div className="hint-banner__title">{activeHint.title}</div>
                <div className="hint-banner__msg">{activeHint.message}</div>
              </div>
              <div className="hint-banner__actions">
                <button type="button" className="hint-apply-btn" onClick={applyActiveHint}>
                  Apply
                </button>
                <button
                  type="button"
                  className="hint-close-btn"
                  onClick={() => setActiveHint(null)}
                  aria-label="Dismiss hint"
                >
                  <CloseIcon className="icon-xs" />
                </button>
              </div>
            </div>
          )}

          {/* Circular 2x5 Number Pad */}
          <section className="pad-stage">
            <NumberPad
              remainingCounts={remainingCounts}
              highlightedDigit={highlightedDigit}
              lockedTool={lockedTool}
              pencilMode={pencilMode}
              onDigitTap={handleDigitTap}
              onEraseTap={handleEraseTap}
            />
          </section>

          {/* Minimalist 4-Icon Bottom Toolbar */}
          <BottomBar
            pencilMode={pencilMode}
            canUndo={game.undoStack.length > 0}
            hasActiveHint={activeHint !== null}
            onTogglePencil={() => setPencilMode((m) => !m)}
            onHintTap={handleHintTap}
            onUndo={handleUndo}
            onRestart={handleRestartPuzzle}
            onNewPuzzle={() => startNewGame(game.tier)}
            onAutoFillCandidates={handleAutoFillCandidates}
            onClearNotes={handleClearNotes}
            onCopyPuzzle={handleCopyPuzzle}
          />

          <WinModal
            game={game}
            tierStats={stats[game.tier]}
            onPlaySameTier={() => startNewGame(game.tier)}
            onPlayNextTier={(next) => startNewGame(next)}
            onGoHome={() => setScreen('home')}
          />
        </div>
      )}

      <ThemeDisplaySheet
        open={displaySheetOpen}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setDisplaySheetOpen(false)}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
