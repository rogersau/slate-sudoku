import { useCallback, useEffect, useMemo, useState } from 'react';
import { DRILL_BANK, type DrillSnapshot } from '../academy/drillBank';
import {
  ACADEMY_CATEGORIES,
  ACADEMY_LESSONS,
  ACADEMY_LESSON_MAP,
  type AcademyLesson,
} from '../academy/lessons';
import {
  DIFFICULTY_META,
  applyIsomorphismToSnapshot,
  bit,
  cellLabel,
  createSolverState,
  findNextStep,
  maskToDigits,
  parsePuzzleString,
  sees,
  type SolveStep,
  type TechniqueId,
} from '../engine';
import type { AcademyProgress, GameSettings } from '../types/game';
import { BackIcon, CheckIcon, GearIcon } from './Icons';
import { LessonBoard } from './LessonBoard';

interface AcademyViewProps {
  initialLessonId: TechniqueId | null;
  openedFromGameHint: boolean;
  progress: AcademyProgress;
  settings: GameSettings;
  hasActiveGame: boolean;
  onBackHome: () => void;
  onReturnToGame: () => void;
  onOpenSettings: () => void;
  onRecordDrillSuccess: (techniqueId: TechniqueId, unaided: boolean) => void;
  onPlayTechniquePuzzle: (puzzle: string, solution: string, label: string) => void;
}

interface PreparedSession {
  boardValues: number[];
  cands: number[];
  solution: string;
  sourcePuzzle: string;
  sourceSolution: string;
  step: SolveStep | null;
}

function buildSessionFromSnapshot(snap: DrillSnapshot, randomize: boolean): PreparedSession {
  const transformed = randomize
    ? applyIsomorphismToSnapshot(snap.board, snap.cands, snap.solution, Math.random)
    : { board: snap.board, cands: snap.cands, solution: snap.solution };

  const boardArr = parsePuzzleString(transformed.board)!;
  const candsArr = Uint16Array.from(transformed.cands);
  const state = createSolverState(boardArr, candsArr);
  const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });

  return {
    boardValues: Array.from(boardArr),
    cands: transformed.cands,
    solution: transformed.solution,
    sourcePuzzle: snap.sourcePuzzle,
    sourceSolution: snap.solution,
    step,
  };
}

function explainWrongDrillPick(
  cell: number,
  digit: number,
  step: SolveStep,
  boardValues: number[],
  cands: number[]
): string {
  if (boardValues[cell] !== 0) {
    return `${cellLabel(cell)} is already filled. Tap an empty square with a candidate for ${digit}.`;
  }
  if ((cands[cell]! & bit(digit)) === 0) {
    return `${cellLabel(cell)} doesn’t have ${digit} as a candidate.`;
  }
  const evSet = new Set([...(step.visual?.evidenceCells ?? step.focusCells), ...(step.visual?.supportCells ?? [])]);
  if (evSet.has(cell)) {
    return `${cellLabel(cell)} is part of the pattern itself — look for a square outside the pattern that gets affected.`;
  }
  const ends = step.visual?.evidenceCells ?? step.focusCells;
  if (ends.length === 2) {
    const seesA = sees(cell, ends[0]!);
    const seesB = sees(cell, ends[1]!);
    if ((seesA && !seesB) || (!seesA && seesB)) {
      return `${cellLabel(cell)} only shares a house with one of the two ends — it could still hold ${digit}.`;
    }
  }
  return `${cellLabel(cell)} (${digit}) isn’t affected by this ${step.name}. Tap Hint if you want to see the pattern.`;
}

export function AcademyView({
  initialLessonId,
  openedFromGameHint,
  progress,
  settings,
  hasActiveGame,
  onBackHome,
  onReturnToGame,
  onOpenSettings,
  onRecordDrillSuccess,
  onPlayTechniquePuzzle,
}: AcademyViewProps) {
  const [selectedId, setSelectedId] = useState<TechniqueId | null>(initialLessonId);
  const [mode, setMode] = useState<'walkthrough' | 'drill'>('walkthrough');

  // Walkthrough state
  const [walkStepIdx, setWalkStepIdx] = useState<0 | 1 | 2>(0);
  const [walkApplied, setWalkApplied] = useState(false);
  const [showAllNotes, setShowAllNotes] = useState(false);
  const [showTipDrawer, setShowTipDrawer] = useState(false);
  const [sampleIndex, setSampleIndex] = useState(0);

  // Drill state
  const [drillSeedCounter, setDrillSeedCounter] = useState(0);
  const [drillSelectedCell, setDrillSelectedCell] = useState<number | null>(null);
  const [drillHighlightDigit, setDrillHighlightDigit] = useState<number | null>(null);
  const [drillReveal, setDrillReveal] = useState<0 | 2 | 3>(0);
  const [drillAssisted, setDrillAssisted] = useState(false);
  const [foundKeys, setFoundKeys] = useState<Set<string>>(() => new Set());
  const [drillFeedback, setDrillFeedback] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [drillPassed, setDrillPassed] = useState(false);

  useEffect(() => {
    setSelectedId(initialLessonId);
  }, [initialLessonId]);

  const lesson: AcademyLesson | null = selectedId
    ? (ACADEMY_LESSON_MAP[selectedId] ?? null)
    : null;

  const snapshots = useMemo(
    () => (selectedId ? (DRILL_BANK[selectedId] ?? []) : []),
    [selectedId]
  );

  const session = useMemo<PreparedSession | null>(() => {
    if (!lesson || snapshots.length === 0) return null;
    if (mode === 'walkthrough') {
      const snap = snapshots[sampleIndex % snapshots.length]!;
      return buildSessionFromSnapshot(snap, false);
    }
    const snap = snapshots[drillSeedCounter % snapshots.length]!;
    return buildSessionFromSnapshot(snap, true);
  }, [drillSeedCounter, lesson, mode, sampleIndex, snapshots]);

  const step = session?.step ?? null;
  const isPlacementStep = (step?.placements.length ?? 0) > 0;
  const targetList = useMemo(() => {
    if (!step) return [];
    return isPlacementStep ? step.placements : step.eliminations;
  }, [isPlacementStep, step]);

  const singleDigitTarget = useMemo(() => {
    if (!lesson?.isSingleDigitDrill || !step?.digit) return null;
    return step.digit;
  }, [lesson, step]);

  // Preselect the pattern's digit automatically in single-digit drills so the learner can scan & answer in ONE tap!
  useEffect(() => {
    if (mode === 'drill') {
      setDrillHighlightDigit(singleDigitTarget);
    }
  }, [mode, singleDigitTarget, drillSeedCounter, selectedId]);

  const resetForLesson = useCallback((nextId: TechniqueId | null, nextMode: 'walkthrough' | 'drill' = 'walkthrough') => {
    setSelectedId(nextId);
    setMode(nextMode);
    setWalkStepIdx(0);
    setWalkApplied(false);
    setShowAllNotes(false);
    setShowTipDrawer(false);
    setSampleIndex(0);
    setDrillSelectedCell(null);
    setDrillHighlightDigit(null);
    setDrillReveal(0);
    setDrillAssisted(false);
    setFoundKeys(new Set());
    setDrillFeedback(null);
    setDrillPassed(false);
  }, []);

  const startFreshDrill = useCallback(() => {
    setDrillSeedCounter((c) => c + 1);
    setDrillSelectedCell(null);
    setDrillReveal(0);
    setDrillAssisted(false);
    setFoundKeys(new Set());
    setDrillFeedback(null);
    setDrillPassed(false);
  }, []);

  const handleDrillAnswer = (cell: number, digit: number) => {
    if (!step || !lesson || !session || drillPassed) return;
    const key = `${cell}:${digit}`;
    if (foundKeys.has(key)) return;

    const isCorrect = targetList.some((t) => t.cell === cell && t.digit === digit);
    if (isCorrect) {
      const nextFound = new Set(foundKeys);
      nextFound.add(key);
      setFoundKeys(nextFound);
      setDrillPassed(true);
      setDrillReveal(3);
      setDrillSelectedCell(null);

      // Award unaided progress only when the learner did NOT reveal the answer
      onRecordDrillSuccess(lesson.id, !drillAssisted);

      const remainingOthers = targetList.length - nextFound.size;
      const suffix = remainingOthers > 0 ? ` (${remainingOthers} more also affected.)` : '';
      setDrillFeedback({
        kind: 'ok',
        text: `${drillAssisted ? 'Got it!' : 'Correct!'} ${step.description}${suffix}`,
      });
    } else {
      setDrillFeedback({
        kind: 'err',
        text: explainWrongDrillPick(cell, digit, step, session.boardValues, session.cands),
      });
    }
  };

  const handleProgressiveDrillHint = () => {
    if (!step) return;
    if (drillReveal === 0) {
      setDrillReveal(2);
      setDrillHighlightDigit(null);
      setDrillFeedback({
        kind: 'info',
        text: step.nudge ?? 'Pattern highlighted — now pick the affected square.',
      });
    } else {
      setDrillReveal(3);
      setDrillAssisted(true);
      setDrillHighlightDigit(null);
      setDrillFeedback({
        kind: 'info',
        text: step.description,
      });
    }
  };

  const masteredSet = useMemo(() => new Set(progress.mastered), [progress.mastered]);
  const nextUnmasteredLesson = useMemo(
    () => ACADEMY_LESSONS.find((l) => !masteredSet.has(l.id)) ?? ACADEMY_LESSONS[0]!,
    [masteredSet]
  );

  // =========================================================================
  // ACADEMY CURRICULUM INDEX
  // =========================================================================
  if (!lesson) {
    return (
      <div className="academy-view">
        <header className="top-bar">
          <button
            type="button"
            className="top-bar-btn"
            onClick={openedFromGameHint && hasActiveGame ? onReturnToGame : onBackHome}
            aria-label="Back"
          >
            <BackIcon className="top-bar-icon" />
          </button>
          <div className="academy-title-cluster">
            <span className="academy-header-title">Learn techniques</span>
            <span className="academy-header-sub">
              {progress.mastered.length} of {ACADEMY_LESSONS.length} mastered
            </span>
          </div>
          <button
            type="button"
            className="top-bar-btn"
            onClick={onOpenSettings}
            aria-label="Settings"
          >
            <GearIcon className="top-bar-icon" />
          </button>
        </header>

        <main className="academy-scroll">
          {/* Single prominent Continue Learning card */}
          <button
            type="button"
            className="continue-card"
            onClick={() => resetForLesson(nextUnmasteredLesson.id, 'walkthrough')}
          >
            <div className="continue-card__left">
              <span className="continue-eyebrow">
                {progress.mastered.length === 0 ? 'Start learning' : 'Continue learning'}
              </span>
              <span className="continue-title">{nextUnmasteredLesson.title}</span>
              <span className="continue-meta">{nextUnmasteredLesson.oneLiner}</span>
            </div>
            <span className="continue-cta">→</span>
          </button>

          {ACADEMY_CATEGORIES.map((category) => {
            const lessons = ACADEMY_LESSONS.filter((l) => l.category === category);
            return (
              <section key={category} className="academy-category">
                <div className="academy-category-title">{category}</div>
                <div className="academy-list">
                  {lessons.map((item) => {
                    const mastered = masteredSet.has(item.id);
                    const count = progress.unaidedCounts[item.id] ?? 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`lesson-row ${mastered ? 'lesson-row--mastered' : ''}`}
                        onClick={() => resetForLesson(item.id, 'walkthrough')}
                      >
                        <div className="lesson-row__copy">
                          <span className="lesson-row__name">{item.title}</span>
                          <span className="lesson-row__sub">{item.oneLiner}</span>
                        </div>
                        <div className="lesson-row__right">
                          {mastered ? (
                            <span className="mastered-badge" aria-label="Mastered">
                              <CheckIcon className="icon-xs" />
                            </span>
                          ) : count > 0 ? (
                            <span className="lesson-progress-pill">{count}/2</span>
                          ) : (
                            <span className="lesson-chevron">›</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {hasActiveGame && (
            <button type="button" className="ghost-btn" onClick={onReturnToGame}>
              Return to your game
            </button>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // INTERACTIVE LESSON & PRACTICE DRILL ("ONE BOARD, ONE THOUGHT, ONE ACTION")
  // =========================================================================
  const lessonIdx = ACADEMY_LESSONS.findIndex((l) => l.id === lesson.id);
  const nextLesson =
    lessonIdx >= 0 && lessonIdx < ACADEMY_LESSONS.length - 1
      ? ACADEMY_LESSONS[lessonIdx + 1]!
      : null;

  const walkthroughStages = step?.visual?.walkthrough ?? [
    { label: '1. Spot it', text: lesson.oneLiner },
    { label: '2. Why it works', text: lesson.spotFastTip },
    { label: '3. Result', text: step?.description ?? '' },
  ];
  const activeWalkStage =
    walkthroughStages[Math.min(walkStepIdx, walkthroughStages.length - 1)]!;
  const walkRevealLevel: 1 | 2 | 3 = walkStepIdx === 0 ? 1 : walkStepIdx === 1 ? 2 : 3;

  const selectedCellCands =
    mode === 'drill' &&
    session &&
    drillSelectedCell !== null &&
    session.boardValues[drillSelectedCell] === 0
      ? maskToDigits(session.cands[drillSelectedCell]!)
      : [];

  // Direct Back when launched from an in-game hint!
  const handleLessonBack = () => {
    if (openedFromGameHint && initialLessonId === lesson.id && hasActiveGame) {
      onReturnToGame();
    } else {
      resetForLesson(null);
    }
  };

  const nextActionLabel =
    walkStepIdx === 0
      ? 'Show me why →'
      : walkStepIdx === 1
      ? isPlacementStep
        ? 'What does it place? →'
        : 'What can I remove? →'
      : 'Try one yourself →';

  return (
    <div className="academy-view">
      <header className="top-bar">
        <button
          type="button"
          className="top-bar-btn"
          onClick={handleLessonBack}
          aria-label={openedFromGameHint ? 'Return to game' : 'Back to lessons'}
        >
          <BackIcon className="top-bar-icon" />
        </button>

        <div className="academy-title-cluster">
          <span className="academy-header-title">{lesson.title}</span>
          <span className="academy-header-sub">
            {mode === 'walkthrough'
              ? `${walkStepIdx + 1} / 3`
              : `${DIFFICULTY_META[lesson.tier].label} drill`}
          </span>
        </div>

        <button
          type="button"
          className="lesson-mode-pill"
          onClick={() => {
            if (mode === 'walkthrough') {
              setMode('drill');
              startFreshDrill();
            } else {
              setMode('walkthrough');
              setWalkStepIdx(0);
              setWalkApplied(false);
            }
          }}
        >
          {mode === 'walkthrough' ? 'Drill' : 'Guide'}
        </button>
      </header>

      <main className="lesson-stage">
        {/* Focused 9x9 Demonstration / Drill Board */}
        {session && (
          <div className="lesson-board-wrap">
            <LessonBoard
              boardValues={session.boardValues}
              cands={session.cands}
              step={step}
              revealLevel={mode === 'walkthrough' ? walkRevealLevel : drillReveal}
              focusOnly={!showAllNotes}
              applied={mode === 'walkthrough' ? walkApplied : false}
              highlightedDigit={mode === 'drill' ? drillHighlightDigit : null}
              selectedCell={mode === 'drill' ? drillSelectedCell : null}
              foundKeys={mode === 'drill' ? foundKeys : undefined}
              isPlacementDrill={isPlacementStep}
              settings={settings}
              onCellTap={(cell) => {
                if (mode !== 'drill') return;
                const val = session.boardValues[cell]!;
                if (val !== 0) {
                  setDrillHighlightDigit((prev) => (prev === val ? null : val));
                  setDrillSelectedCell(null);
                  return;
                }
                // One-tap answer on single-digit drills!
                if (singleDigitTarget !== null && !drillPassed) {
                  handleDrillAnswer(cell, singleDigitTarget);
                  return;
                }
                setDrillSelectedCell((prev) => (prev === cell ? null : cell));
              }}
            />
          </div>
        )}

        {/* Quiet board utility bar: Focus vs All Notes (+ Preview After on step 3) */}
        <div className="lesson-micro-bar">
          <button
            type="button"
            className={`micro-pill ${showAllNotes ? 'micro-pill--on' : ''}`}
            onClick={() => setShowAllNotes((v) => !v)}
          >
            {showAllNotes ? 'All notes: On' : 'All notes'}
          </button>

          {mode === 'walkthrough' && walkStepIdx === 2 && (
            <button
              type="button"
              className={`micro-pill ${walkApplied ? 'micro-pill--on' : ''}`}
              onClick={() => setWalkApplied((a) => !a)}
            >
              {walkApplied ? 'After' : 'Before'}
            </button>
          )}

          {mode === 'walkthrough' && (
            <button
              type="button"
              className={`micro-pill ${showTipDrawer ? 'micro-pill--on' : ''}`}
              onClick={() => setShowTipDrawer((v) => !v)}
            >
              Spotting tip
            </button>
          )}
        </div>

        {/* ===============================================================
            WALKTHROUGH: ONE THOUGHT + ONE ACTION (NO SCROLLING!)
            =============================================================== */}
        {mode === 'walkthrough' && session && (
          <div className="coach-box">
            {showTipDrawer ? (
              <p className="coach-box__text">{lesson.spotFastTip}</p>
            ) : (
              <>
                <p className="coach-box__text">{activeWalkStage.text}</p>
                {walkStepIdx === 1 && step?.visual?.forcingTrace && step.visual.forcingTrace.length > 0 && (
                  <div className="forcing-trace-chips">
                    {step.visual.forcingTrace.slice(0, 4).map((line, i) => (
                      <span key={i} className="trace-chip">
                        {line}
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="coach-box__controls">
              {walkStepIdx > 0 && (
                <button
                  type="button"
                  className="coach-back-btn"
                  onClick={() => {
                    setShowTipDrawer(false);
                    setWalkApplied(false);
                    setWalkStepIdx((i) => Math.max(0, i - 1) as 0 | 1 | 2);
                  }}
                >
                  ‹ Back
                </button>
              )}

              <button
                type="button"
                className="primary-btn coach-primary-btn"
                onClick={() => {
                  setShowTipDrawer(false);
                  if (walkStepIdx < 2) {
                    setWalkStepIdx((i) => (i + 1) as 0 | 1 | 2);
                  } else {
                    setMode('drill');
                    startFreshDrill();
                  }
                }}
              >
                {nextActionLabel}
              </button>
            </div>

            {walkStepIdx === 2 && (
              <div className="coach-footer-links">
                {snapshots.length > 1 && (
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => {
                      setSampleIndex((i) => (i + 1) % snapshots.length);
                      setWalkStepIdx(0);
                      setWalkApplied(false);
                    }}
                  >
                    Another example
                  </button>
                )}
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() =>
                    onPlayTechniquePuzzle(
                      session.sourcePuzzle,
                      session.sourceSolution,
                      lesson.shortTitle
                    )
                  }
                >
                  Play full puzzle
                </button>
              </div>
            )}
          </div>
        )}

        {/* ===============================================================
            PRACTICE DRILL: FAST, DIRECT, REWARDING
            =============================================================== */}
        {mode === 'drill' && session && (
          <div className="coach-box">
            {!drillPassed ? (
              <>
                {singleDigitTarget !== null ? (
                  <p className="coach-box__text">
                    {isPlacementStep ? (
                      <>
                        Tap the square where <strong>{singleDigitTarget}</strong> must go.
                      </>
                    ) : (
                      <>
                        Tap a square where <strong>{singleDigitTarget}</strong> can be removed.
                      </>
                    )}
                  </p>
                ) : drillSelectedCell !== null && selectedCellCands.length > 0 ? (
                  <div className="drill-picker">
                    <span className="drill-picker__label">
                      {isPlacementStep ? 'Place in' : 'Remove from'} {cellLabel(drillSelectedCell)}:
                    </span>
                    <div className="drill-picker__btns">
                      {selectedCellCands.map((d) => (
                        <button
                          key={d}
                          type="button"
                          className="drill-cand-btn"
                          onClick={() => handleDrillAnswer(drillSelectedCell, d)}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="coach-box__text">
                    Tap an open square affected by this <strong>{lesson.shortTitle}</strong> to pick the candidate.
                  </p>
                )}

                {drillFeedback && (
                  <div className={`drill-feedback drill-feedback--${drillFeedback.kind}`}>
                    {drillFeedback.text}
                  </div>
                )}

                <div className="coach-box__controls">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={handleProgressiveDrillHint}
                  >
                    {drillReveal === 0 ? 'Hint: Show pattern' : 'Reveal answer'}
                  </button>
                </div>
              </>
            ) : (
              <>
                {drillFeedback && (
                  <div className="drill-feedback drill-feedback--ok">{drillFeedback.text}</div>
                )}
                <div className="coach-box__controls">
                  <button type="button" className="primary-btn" onClick={startFreshDrill}>
                    Another one →
                  </button>
                  {nextLesson && (
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => resetForLesson(nextLesson.id, 'walkthrough')}
                    >
                      Next: {nextLesson.shortTitle}
                    </button>
                  )}
                </div>
                <div className="coach-footer-links">
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() =>
                      onPlayTechniquePuzzle(
                        session.sourcePuzzle,
                        session.sourceSolution,
                        lesson.shortTitle
                      )
                    }
                  >
                    Play a full puzzle with {lesson.shortTitle}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
