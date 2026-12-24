import { useRef, useState } from 'react';
import { ACADEMY_LESSON_MAP } from './academy/lessons';
import { DIFFICULTY_META } from './engine';
import { AcademyView } from './components/AcademyView';
import { BottomBar } from './components/BottomBar';
import { HomeView } from './components/HomeView';
import { BackIcon, CloseIcon, PaletteIcon } from './components/Icons';
import { NumberPad } from './components/NumberPad';
import { SudokuBoard } from './components/SudokuBoard';
import { ThemeDisplaySheet } from './components/ThemeDisplaySheet';
import { WinModal } from './components/WinModal';
import { getTodayDateString, useSudokuGame, type ScreenView } from './state/useSudokuGame';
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
    masteredLessons,
    academyLessonId,
    openAcademy,
    recordMasteredLesson,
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
    startPracticePuzzleFromSeed,
    handleCellTap,
    handleDigitTap,
    handleEraseTap,
    handleUndo,
    handleRestartPuzzle,
    handleAutoFillCandidates,
    handleClearNotes,
    handleHintTap,
    advanceHintStage,
    applyActiveHint,
  } = useSudokuGame();

  const [displaySheetOpen, setDisplaySheetOpen] = useState(false);
  const academyReturnScreenRef = useRef<ScreenView>('home');

  const handleOpenAcademy = (lessonId?: Parameters<typeof openAcademy>[0], fromScreen?: ScreenView) => {
    academyReturnScreenRef.current = fromScreen ?? (screen === 'game' ? 'game' : 'home');
    openAcademy(lessonId ?? null);
  };

  const handleCopyPuzzle = async () => {
    if (!game) return;
    try {
      await navigator.clipboard.writeText(game.puzzle);
      showToast('Copied 81-char puzzle string');
    } catch {
      showToast('Clipboard unavailable');
    }
  };

  const hintHasLesson =
    activeHint?.step && !activeHint.isErrorWarning
      ? Boolean(ACADEMY_LESSON_MAP[activeHint.step.technique])
      : false;

  return (
    <div className="app-shell">
      {screen === 'academy' ? (
        <AcademyView
          initialLessonId={academyLessonId}
          masteredLessons={masteredLessons}
          settings={settings}
          hasActiveGame={Boolean(game && !game.completed)}
          onBack={() => {
            const target = academyReturnScreenRef.current === 'game' && game ? 'game' : 'home';
            setScreen(target);
          }}
          onOpenSettings={() => setDisplaySheetOpen(true)}
          onMarkMastered={recordMasteredLesson}
          onPlayTechniquePuzzle={(puzzle, solution, label) => {
            startPracticePuzzleFromSeed(puzzle, solution, label);
          }}
        />
      ) : screen === 'home' || !game ? (
        <HomeView
          activeGame={game}
          stats={stats}
          todayStr={getTodayDateString()}
          dailyCompleted={dailyCompleted}
          masteredLessonsCount={masteredLessons.length}
          generatingTier={generatingTier}
          onResumeGame={() => setScreen('game')}
          onStartDifficulty={startNewGame}
          onStartDaily={startDailyGame}
          onImportPuzzle={startImportedGame}
          onOpenAcademy={() => handleOpenAcademy(null, 'home')}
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

          {/* Progressive 3-Stage Smart Logical Hint Coach */}
          {activeHint && (
            <div className={`hint-banner ${activeHint.isErrorWarning ? 'hint-banner--error' : ''}`}>
              <div className="hint-banner__copy">
                <div className="hint-banner__top-row">
                  <span className="hint-banner__title">{activeHint.title}</span>
                  {!activeHint.isErrorWarning && !activeHint.isNightmareFallback && (
                    <span className="hint-stage-badge">
                      {activeHint.stage === 1
                        ? '1/3 Nudge'
                        : activeHint.stage === 2
                        ? '2/3 Pattern'
                        : '3/3 Proof'}
                    </span>
                  )}
                  {hintHasLesson && activeHint.step && (
                    <button
                      type="button"
                      className="hint-learn-link"
                      onClick={() => handleOpenAcademy(activeHint.step!.technique, 'game')}
                    >
                      Learn ↗
                    </button>
                  )}
                </div>
                <div className="hint-banner__msg">{activeHint.message}</div>
              </div>
              <div className="hint-banner__actions">
                {!activeHint.isErrorWarning &&
                !activeHint.isNightmareFallback &&
                activeHint.stage < 3 ? (
                  <button type="button" className="hint-apply-btn" onClick={advanceHintStage}>
                    {activeHint.stage === 1 ? 'Pattern' : 'Answer'}
                  </button>
                ) : (
                  <button type="button" className="hint-apply-btn" onClick={applyActiveHint}>
                    Apply
                  </button>
                )}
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
