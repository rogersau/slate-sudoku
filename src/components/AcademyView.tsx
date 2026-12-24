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
  cellLabel,
  createSolverState,
  findNextStep,
  maskToDigits,
  parsePuzzleString,
  type SolveStep,
  type TechniqueId,
} from '../engine';
import type { GameSettings } from '../types/game';
import { BackIcon, CheckIcon, PaletteIcon } from './Icons';
import { LessonBoard } from './LessonBoard';

interface AcademyViewProps {
  initialLessonId: TechniqueId | null;
  masteredLessons: string[];
  settings: GameSettings;
  hasActiveGame: boolean;
  onBack: () => void;
  onOpenSettings: () => void;
  onMarkMastered: (techniqueId: TechniqueId) => void;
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

function buildSessionFromSnapshot(
  snap: DrillSnapshot,
  randomize: boolean
): PreparedSession {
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

export function AcademyView({
  initialLessonId,
  masteredLessons,
  settings,
  hasActiveGame,
  onBack,
  onOpenSettings,
  onMarkMastered,
  onPlayTechniquePuzzle,
}: AcademyViewProps) {
  const [selectedId, setSelectedId] = useState<TechniqueId | null>(initialLessonId);
  const [mode, setMode] = useState<'walkthrough' | 'drill'>('walkthrough');

  // Walkthrough state
  const [walkStepIdx, setWalkStepIdx] = useState<0 | 1 | 2>(0);
  const [walkApplied, setWalkApplied] = useState(false);
  const [sampleIndex, setSampleIndex] = useState(0);

  // Drill state
  const [drillSeedCounter, setDrillSeedCounter] = useState(0);
  const [drillSelectedCell, setDrillSelectedCell] = useState<number | null>(null);
  const [drillHighlightDigit, setDrillHighlightDigit] = useState<number | null>(null);
  const [drillReveal, setDrillReveal] = useState<0 | 2 | 3>(0);
  const [foundKeys, setFoundKeys] = useState<Set<string>>(() => new Set());
  const [drillFeedback, setDrillFeedback] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [drillCompleted, setDrillCompleted] = useState(false);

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
    // Drill mode: fresh randomized isomorphism every time!
    const snap = snapshots[drillSeedCounter % snapshots.length]!;
    return buildSessionFromSnapshot(snap, true);
  }, [drillSeedCounter, lesson, mode, sampleIndex, snapshots]);

  const resetForLesson = useCallback((nextId: TechniqueId | null, nextMode: 'walkthrough' | 'drill' = 'walkthrough') => {
    setSelectedId(nextId);
    setMode(nextMode);
    setWalkStepIdx(0);
    setWalkApplied(false);
    setSampleIndex(0);
    setDrillSelectedCell(null);
    setDrillHighlightDigit(null);
    setDrillReveal(0);
    setFoundKeys(new Set());
    setDrillFeedback(null);
    setDrillCompleted(false);
  }, []);

  const startFreshDrill = useCallback(() => {
    setDrillSeedCounter((c) => c + 1);
    setDrillSelectedCell(null);
    setDrillHighlightDigit(null);
    setDrillReveal(0);
    setFoundKeys(new Set());
    setDrillFeedback(null);
    setDrillCompleted(false);
  }, []);

  const step = session?.step ?? null;
  const isPlacementStep = (step?.placements.length ?? 0) > 0;
  const targetList = useMemo(() => {
    if (!step) return [];
    return isPlacementStep ? step.placements : step.eliminations;
  }, [isPlacementStep, step]);

  // Cap required discoveries on huge multi-elim clusters (e.g. 3D Medusa wiping 8 cells) to 3 so drills stay crisp!
  const requiredToPass = Math.min(targetList.length, 3);

  const handleDrillCandidatePick = (cell: number, digit: number) => {
    if (!step || !lesson || drillCompleted) return;
    const key = `${cell}:${digit}`;
    if (foundKeys.has(key)) return;

    const isTarget = targetList.some((t) => t.cell === cell && t.digit === digit);
    if (isTarget) {
      const nextFound = new Set(foundKeys);
      nextFound.add(key);
      setFoundKeys(nextFound);

      if (nextFound.size >= requiredToPass) {
        setDrillCompleted(true);
        setDrillReveal(3);
        onMarkMastered(lesson.id);
        setDrillFeedback({
          kind: 'ok',
          text: `Nailed it! ${step.description}`,
        });
      } else {
        setDrillFeedback({
          kind: 'ok',
          text: `Spot on! ${digit} in ${cellLabel(cell)} (${nextFound.size}/${requiredToPass} found — find ${requiredToPass - nextFound.size} more).`,
        });
      }
    } else {
      setDrillFeedback({
        kind: 'err',
        text: `${cellLabel(cell)} (${digit}) isn’t ${isPlacementStep ? 'placed' : 'eliminated'} by this ${lesson.shortTitle}. Try scanning with the digit filter or tap Show Pattern.`,
      });
    }
  };

  const masteredSet = useMemo(() => new Set(masteredLessons), [masteredLessons]);

  // =========================================================================
  // ACADEMY CURRICULUM INDEX
  // =========================================================================
  if (!lesson) {
    return (
      <div className="academy-view">
        <header className="top-bar">
          <button type="button" className="top-bar-btn" onClick={onBack} aria-label="Back">
            <BackIcon className="top-bar-icon" />
          </button>
          <div className="academy-title-cluster">
            <span className="academy-header-title">Technique Academy</span>
            <span className="academy-header-sub">
              {masteredLessons.length} / {ACADEMY_LESSONS.length} Mastered
            </span>
          </div>
          <button
            type="button"
            className="top-bar-btn"
            onClick={onOpenSettings}
            aria-label="Theme and display settings"
          >
            <PaletteIcon className="top-bar-icon" />
          </button>
        </header>

        <main className="academy-scroll">
          <div className="academy-intro">
            Step through visual proofs on real boards, then drill each technique on freshly rotated grids until spotting X-Wings, Wings, and Chains feels effortless.
          </div>

          {ACADEMY_CATEGORIES.map((category) => {
            const lessons = ACADEMY_LESSONS.filter((l) => l.category === category);
            return (
              <section key={category} className="academy-category">
                <div className="academy-category-title">{category}</div>
                <div className="academy-list">
                  {lessons.map((item) => {
                    const mastered = masteredSet.has(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`lesson-card ${mastered ? 'lesson-card--mastered' : ''}`}
                        onClick={() => resetForLesson(item.id, 'walkthrough')}
                      >
                        <div className="lesson-card__main">
                          <div className="lesson-card__top">
                            <span className="lesson-card__name">{item.title}</span>
                            <span className="lesson-tier-chip">
                              {DIFFICULTY_META[item.tier].label}
                            </span>
                          </div>
                          <div className="lesson-card__one-liner">{item.oneLiner}</div>
                        </div>
                        <div className="lesson-card__status">
                          {mastered ? (
                            <span className="mastered-badge" aria-label="Mastered">
                              <CheckIcon className="icon-xs" />
                            </span>
                          ) : (
                            <span className="lesson-arrow">→</span>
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
            <button type="button" className="ghost-btn" onClick={onBack}>
              Return to your game
            </button>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // INTERACTIVE LESSON & PRACTICE DRILL VIEW
  // =========================================================================
  const lessonIdx = ACADEMY_LESSONS.findIndex((l) => l.id === lesson.id);
  const nextLesson =
    lessonIdx >= 0 && lessonIdx < ACADEMY_LESSONS.length - 1
      ? ACADEMY_LESSONS[lessonIdx + 1]!
      : null;

  const walkthroughStages = step?.visual?.walkthrough ?? [
    { label: '1. Spot the pattern', text: lesson.oneLiner },
    { label: '2. Why it works', text: lesson.howItWorks },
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

  return (
    <div className="academy-view">
      <header className="top-bar">
        <button
          type="button"
          className="top-bar-btn"
          onClick={() => resetForLesson(null)}
          aria-label="Back to academy list"
        >
          <BackIcon className="top-bar-icon" />
        </button>

        <div className="academy-title-cluster">
          <span className="academy-header-title">{lesson.shortTitle}</span>
          <span className="academy-header-sub">
            {DIFFICULTY_META[lesson.tier].label.toUpperCase()}
            {masteredSet.has(lesson.id) ? ' • MASTERED' : ''}
          </span>
        </div>

        <button
          type="button"
          className="top-bar-btn"
          onClick={onOpenSettings}
          aria-label="Theme and display settings"
        >
          <PaletteIcon className="top-bar-icon" />
        </button>
      </header>

      {/* Mode Switcher: Walkthrough vs Practice Drill */}
      <div className="lesson-mode-bar">
        <div className="segmented-control segmented-control--two">
          <button
            type="button"
            className={`seg-btn ${mode === 'walkthrough' ? 'seg-btn--active' : ''}`}
            onClick={() => {
              setMode('walkthrough');
              setWalkStepIdx(0);
              setWalkApplied(false);
            }}
          >
            Walkthrough
          </button>
          <button
            type="button"
            className={`seg-btn ${mode === 'drill' ? 'seg-btn--active' : ''}`}
            onClick={() => {
              setMode('drill');
              startFreshDrill();
            }}
          >
            Practice Drill
          </button>
        </div>
      </div>

      <main className="lesson-scroll">
        {/* Live 9x9 Interactive Demonstration / Drill Board */}
        {session && (
          <div className="lesson-board-wrap">
            <LessonBoard
              boardValues={session.boardValues}
              cands={session.cands}
              step={step}
              revealLevel={mode === 'walkthrough' ? walkRevealLevel : drillReveal}
              applied={mode === 'walkthrough' ? walkApplied : false}
              highlightedDigit={mode === 'drill' ? drillHighlightDigit : null}
              selectedCell={mode === 'drill' ? drillSelectedCell : null}
              foundKeys={mode === 'drill' ? foundKeys : undefined}
              settings={settings}
              onCellTap={(cell) => {
                if (mode !== 'drill') return;
                const val = session.boardValues[cell]!;
                if (val !== 0) {
                  setDrillHighlightDigit((prev) => (prev === val ? null : val));
                  setDrillSelectedCell(null);
                } else {
                  setDrillSelectedCell((prev) => (prev === cell ? null : cell));
                }
              }}
            />
          </div>
        )}

        {/* ===============================================================
            WALKTHROUGH CONTROLS & EXPLANATION
            =============================================================== */}
        {mode === 'walkthrough' && session && (
          <div className="lesson-panel">
            <div className="walk-stepper">
              {[0, 1, 2].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`walk-pill ${walkStepIdx === idx ? 'walk-pill--active' : ''}`}
                  onClick={() => {
                    setWalkStepIdx(idx as 0 | 1 | 2);
                    if (idx < 2) setWalkApplied(false);
                  }}
                >
                  {idx === 0 ? '1. Spot It' : idx === 1 ? '2. Logic' : '3. Result'}
                </button>
              ))}
            </div>

            <div className="walk-card">
              <div className="walk-card__head">
                <span className="walk-card__label">{activeWalkStage.label}</span>
                {walkStepIdx === 2 && (
                  <button
                    type="button"
                    className={`mini-toggle-btn ${walkApplied ? 'mini-toggle-btn--on' : ''}`}
                    onClick={() => setWalkApplied((a) => !a)}
                  >
                    {walkApplied ? 'Showing After' : 'Preview After'}
                  </button>
                )}
              </div>
              <p className="walk-card__text">{activeWalkStage.text}</p>

              {/* Proof Legend */}
              <div className="proof-legend">
                <span className="legend-item">
                  <span className="legend-line legend-line--strong" /> Strong link
                </span>
                <span className="legend-item">
                  <span className="legend-line legend-line--weak" /> Weak link
                </span>
                <span className="legend-item">
                  <span className="legend-dot legend-dot--elim" /> Eliminated
                </span>
              </div>
            </div>

            <div className="coach-tip-card">
              <div className="coach-tip-title">How to spot {lesson.shortTitle} fast</div>
              <p className="coach-tip-body">{lesson.spotFastTip}</p>
            </div>

            <div className="lesson-actions-row">
              <button
                type="button"
                className="primary-btn"
                onClick={() => {
                  setMode('drill');
                  startFreshDrill();
                }}
              >
                Try Practice Drill →
              </button>
            </div>

            <div className="lesson-secondary-row">
              {snapshots.length > 1 && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    setSampleIndex((i) => (i + 1) % snapshots.length);
                    setWalkStepIdx(0);
                    setWalkApplied(false);
                  }}
                >
                  Another Example ({(sampleIndex % snapshots.length) + 1}/{snapshots.length})
                </button>
              )}
              <button
                type="button"
                className="secondary-btn"
                onClick={() =>
                  onPlayTechniquePuzzle(
                    session.sourcePuzzle,
                    session.sourceSolution,
                    lesson.shortTitle
                  )
                }
              >
                Play Full Puzzle
              </button>
            </div>
          </div>
        )}

        {/* ===============================================================
            INTERACTIVE PRACTICE DRILL CONTROLS
            =============================================================== */}
        {mode === 'drill' && session && (
          <div className="lesson-panel">
            {/* Compact 1-9 highlight strip (uses Slate Sudoku's elimination shading!) */}
            <div className="digit-filter-strip" role="group" aria-label="Highlight digit filter">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`filter-digit-btn ${drillHighlightDigit === d ? 'filter-digit-btn--active' : ''}`}
                  onClick={() => setDrillHighlightDigit((prev) => (prev === d ? null : d))}
                >
                  {d}
                </button>
              ))}
            </div>

            {/* Prompt & Selected Cell Candidate Picker */}
            <div className="drill-box">
              <div className="drill-box__header">
                <span className="drill-box__goal">
                  {drillCompleted
                    ? `Drill Cleared • ${lesson.shortTitle}`
                    : isPlacementStep
                    ? `Find the ${lesson.shortTitle} placement (${foundKeys.size}/${requiredToPass})`
                    : `Find the ${lesson.shortTitle} elimination (${foundKeys.size}/${requiredToPass})`}
                </span>
              </div>

              {!drillCompleted && (
                <>
                  {drillSelectedCell !== null && selectedCellCands.length > 0 ? (
                    <div className="drill-picker">
                      <span className="drill-picker__label">
                        {isPlacementStep ? 'Place in' : 'Eliminate from'} {cellLabel(drillSelectedCell)}:
                      </span>
                      <div className="drill-picker__btns">
                        {selectedCellCands.map((d) => {
                          const alreadyFound = foundKeys.has(`${drillSelectedCell}:${d}`);
                          return (
                            <button
                              key={d}
                              type="button"
                              className={`drill-cand-btn ${alreadyFound ? 'drill-cand-btn--done' : ''}`}
                              disabled={alreadyFound}
                              onClick={() => handleDrillCandidatePick(drillSelectedCell, d)}
                            >
                              {d}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <p className="drill-instruction">
                      Tap a digit above to scan with elimination shading, then tap an open cell on the board to pick the candidate this <strong>{lesson.shortTitle}</strong> {isPlacementStep ? 'places' : 'eliminates'}.
                    </p>
                  )}
                </>
              )}

              {drillFeedback && (
                <div className={`drill-feedback drill-feedback--${drillFeedback.kind}`}>
                  {drillFeedback.text}
                </div>
              )}
            </div>

            {!drillCompleted ? (
              <div className="drill-assist-row">
                {step?.digit && (
                  <button
                    type="button"
                    className="assist-btn"
                    onClick={() => {
                      setDrillHighlightDigit(step.digit!);
                      setDrillFeedback({
                        kind: 'info',
                        text: `Hint: Focus on digit ${step.digit}.`,
                      });
                    }}
                  >
                    Highlight Digit
                  </button>
                )}
                <button
                  type="button"
                  className="assist-btn"
                  onClick={() => {
                    setDrillReveal(2);
                    setDrillHighlightDigit(null);
                    setDrillFeedback({
                      kind: 'info',
                      text: step?.nudge ?? 'Pattern highlighted — now spot the elimination target!',
                    });
                  }}
                >
                  Show Pattern
                </button>
                <button
                  type="button"
                  className="assist-btn"
                  onClick={() => {
                    setDrillReveal(3);
                    setDrillHighlightDigit(null);
                    setDrillFeedback({
                      kind: 'info',
                      text: step?.description ?? '',
                    });
                  }}
                >
                  Reveal Answer
                </button>
              </div>
            ) : (
              <div className="drill-done-actions">
                <button type="button" className="primary-btn" onClick={startFreshDrill}>
                  Fresh Rotated Drill →
                </button>
                <div className="lesson-secondary-row">
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() =>
                      onPlayTechniquePuzzle(session.sourcePuzzle, session.solution, lesson.shortTitle)
                    }
                  >
                    Play Full Puzzle
                  </button>
                  {nextLesson && (
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => resetForLesson(nextLesson.id, 'walkthrough')}
                    >
                      Next: {nextLesson.shortTitle} →
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
