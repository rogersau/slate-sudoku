import { useRef, useState } from 'react';
import { ACADEMY_LESSON_MAP } from './academy/lessons';
import { DIFFICULTY_META } from './engine';
import { AcademyView } from './components/AcademyView';
import { BottomBar } from './components/BottomBar';
import { HomeView } from './components/HomeView';
import { BackIcon, CloseIcon, GearIcon } from './components/Icons';
import { NumberPad } from './components/NumberPad';
import { SudokuBoard } from './components/SudokuBoard';
import { ThemeDisplaySheet } from './components/ThemeDisplaySheet';
import { WinModal } from './components/WinModal';
import { getTodayDateString, useSudokuGame } from './state/useSudokuGame';
import { formatTimerCompact } from './utils/formatTime';

export function App() {
  const [displaySheetOpen, setDisplaySheetOpen] = useState(false);
  const [homeModalOpen, setHomeModalOpen] = useState(false);
  const openedAcademyFromHintRef = useRef(false);

  const {
    screen,
    setScreen,
    game,
    savedMainGame,
    savedDailyGame,
    lastDifficulty,
    settings,
    updateSettings,
    stats,
    dailyCompleted,
    academyProgress,
    academyLessonId,
    openAcademy,
    recordDrillSuccess,
    selectedCell,
    highlightedDigit,
    lockedDigit,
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
    resumeMainGame,
    startImportedGame,
    startPracticePuzzleFromSeed,
    handleCellTap,
    handleDigitTap,
    handleDigitLongPress,
    handleEraseTap,
    handleUndo,
    handleRestartPuzzle,
    handleAutoFillCandidates,
    handleClearNotes,
    handleHintTap,
    advanceHintStage,
    applyActiveHint,
  } = useSudokuGame(displaySheetOpen || homeModalOpen);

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

  const hasGameProgress = Boolean(
    game && !game.completed && (game.undoStack.length > 0 || game.elapsedSeconds > 15)
  );

  return (
    <div className="app-shell">
      {screen === 'academy' ? (
        <AcademyView
          initialLessonId={academyLessonId}
          openedFromGameHint={openedAcademyFromHintRef.current}
          progress={academyProgress}
          settings={settings}
          hasActiveGame={Boolean(game && !game.completed) || Boolean(savedMainGame && !savedMainGame.completed)}
          onBackHome={() => {
            openedAcademyFromHintRef.current = false;
            setScreen('home');
          }}
          onReturnToGame={() => {
            openedAcademyFromHintRef.current = false;
            if (game && !game.completed) {
              setScreen('game');
            } else {
              resumeMainGame();
            }
          }}
          onOpenSettings={() => setDisplaySheetOpen(true)}
          onRecordDrillSuccess={recordDrillSuccess}
          onPlayTechniquePuzzle={(puzzle, solution, label) => {
            openedAcademyFromHintRef.current = false;
            startPracticePuzzleFromSeed(puzzle, solution, label);
          }}
        />
      ) : screen === 'home' || !game ? (
        <HomeView
          savedMainGame={savedMainGame}
          savedDailyGame={savedDailyGame}
          lastDifficulty={lastDifficulty}
          stats={stats}
          todayStr={getTodayDateString()}
          dailyCompleted={dailyCompleted}
          masteredLessonsCount={academyProgress.mastered.length}
          generatingTier={generatingTier}
          onResumeMainGame={resumeMainGame}
          onStartDifficulty={startNewGame}
          onStartDaily={startDailyGame}
          onImportPuzzle={startImportedGame}
          onOpenAcademy={() => {
            openedAcademyFromHintRef.current = false;
            openAcademy(null);
          }}
          onOpenSettings={() => setDisplaySheetOpen(true)}
          onModalStateChange={setHomeModalOpen}
        />
      ) : (
        <div className="game-view">
          {/* Minimalist Top Bar: Back | Timer & Tier | Settings */}
          <header className="top-bar">
            <button
              type="button"
              className="top-bar-btn"
              onClick={() => {
                setActiveHint(null);
                setScreen('home');
              }}
              aria-label="Back to menu"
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
                  <span className="tier-pill">
                    {DIFFICULTY_META[game.tier].label.toUpperCase()}
                    {game.source === 'daily' ? ' • DAILY' : ''}
                  </span>
                </>
              ) : (
                <span className="tier-pill tier-pill--solo">
                  {DIFFICULTY_META[game.tier].label.toUpperCase()}
                  {game.source === 'daily' ? ' • DAILY' : ''}
                </span>
              )}
            </button>

            <button
              type="button"
              className="top-bar-btn"
              onClick={() => setDisplaySheetOpen(true)}
              aria-label="Settings"
            >
              <GearIcon className="top-bar-icon" />
            </button>
          </header>

          {/* Stationary 9x9 Borderless Floating Board */}
          <main className="board-stage">
            <SudokuBoard
              values={game.values}
              given={game.given}
              notes={game.notes}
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

          {/* Bottom Interaction Zone: Either NumberPad OR Progressive Hint Coach (keeps board 100% stationary!) */}
          <section className="pad-stage">
            {activeHint ? (
              <div
                className={`hint-coach-panel ${activeHint.isErrorWarning ? 'hint-coach-panel--error' : ''}`}
                role="region"
                aria-label="Hint coach"
              >
                <div className="hint-coach-head">
                  <div className="hint-coach-titles">
                    <span className="hint-banner__title">{activeHint.title}</span>
                    {!activeHint.isErrorWarning && !activeHint.isUnresolvedFallback && (
                      <span className="hint-stage-badge">
                        {activeHint.stage === 1
                          ? 'Look here'
                          : activeHint.stage === 2
                          ? 'Pattern'
                          : 'Explain'}
                      </span>
                    )}
                  </div>
                  <div className="hint-coach-head-right">
                    {hintHasLesson && activeHint.step && (
                      <button
                        type="button"
                        className="hint-learn-link"
                        onClick={() => {
                          openedAcademyFromHintRef.current = true;
                          openAcademy(activeHint.step!.technique);
                        }}
                      >
                        Learn ↗
                      </button>
                    )}
                    <button
                      type="button"
                      className="hint-close-btn"
                      onClick={() => setActiveHint(null)}
                      aria-label="Close hint"
                    >
                      <CloseIcon className="icon-xs" />
                    </button>
                  </div>
                </div>

                <p className="hint-coach-msg">{activeHint.message}</p>

                <div className="hint-coach-actions">
                  {!activeHint.isErrorWarning &&
                  !activeHint.isUnresolvedFallback &&
                  activeHint.stage < 3 ? (
                    <button type="button" className="primary-btn" onClick={advanceHintStage}>
                      {activeHint.stage === 1 ? 'Show pattern →' : 'Explain answer →'}
                    </button>
                  ) : (
                    <button type="button" className="primary-btn" onClick={applyActiveHint}>
                      {activeHint.isErrorWarning
                        ? 'Clear wrong entries'
                        : activeHint.isUnresolvedFallback
                        ? 'Reveal cell'
                        : 'Apply'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <NumberPad
                remainingCounts={remainingCounts}
                highlightedDigit={highlightedDigit}
                lockedDigit={lockedDigit}
                pencilMode={pencilMode}
                onDigitTap={handleDigitTap}
                onDigitLongPress={handleDigitLongPress}
                onEraseTap={handleEraseTap}
              />
            )}
          </section>

          {/* Clean 4-Icon Bottom Toolbar: More | Hint | Pencil | Undo */}
          <BottomBar
            pencilMode={pencilMode}
            canUndo={game.undoStack.length > 0 && !game.completed}
            hintStage={activeHint ? activeHint.stage : null}
            hasProgress={hasGameProgress}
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
