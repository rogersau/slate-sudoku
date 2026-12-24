import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PEERS,
  applyIsomorphism,
  bit,
  cellLabel,
  computeCandidates,
  createSolverState,
  findNextStep,
  generateDailyPuzzle,
  generatePuzzleForTier,
  gradePuzzle,
  importCustomPuzzle,
  parsePuzzleString,
  popcount,
  type DifficultyTier,
  type GeneratedPuzzle,
  type TechniqueId,
} from '../engine';
import { applyThemeToDocument } from '../themes';
import type { ActiveGame, ActiveHint, GameSettings, StatsMap } from '../types/game';
import type { WorkerPayload, WorkerRequest, WorkerResponse } from '../workers/generator.worker';
import {
  loadActiveGame,
  loadDailyCompleted,
  loadMasteredLessons,
  loadSettings,
  loadStats,
  loadUsedBankIndices,
  markDailyCompleted,
  markLessonMastered,
  recordUsedBankIndex,
  saveActiveGame,
  saveSettings,
  saveStats,
} from './storage';

export type ScreenView = 'home' | 'game' | 'academy';

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildActiveGame(gen: GeneratedPuzzle): ActiveGame {
  const values = Array.from({ length: 81 }, (_, i) => Number(gen.puzzle[i] ?? '0'));
  const given = values.map((v) => v !== 0);
  const notes = new Array<number>(81).fill(0);

  return {
    id: gen.id,
    puzzle: gen.puzzle,
    solution: gen.solution,
    tier: gen.tier,
    grade: gen.grade,
    source: gen.source,
    seedLabel: gen.seedLabel,
    given,
    values,
    notes,
    elapsedSeconds: 0,
    hintsUsed: 0,
    mistakes: 0,
    completed: false,
    undoStack: [],
  };
}

export function useSudokuGame() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [stats, setStats] = useState<StatsMap>(() => loadStats());
  const [dailyCompleted, setDailyCompleted] = useState<string[]>(() => loadDailyCompleted());
  const [masteredLessons, setMasteredLessons] = useState<string[]>(() => loadMasteredLessons());
  const [academyLessonId, setAcademyLessonId] = useState<TechniqueId | null>(null);
  const [game, setGame] = useState<ActiveGame | null>(() => loadActiveGame());
  const [screen, setScreen] = useState<ScreenView>(() => (loadActiveGame() ? 'game' : 'home'));

  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [highlightedDigit, setHighlightedDigit] = useState<number | null>(null);
  const [lockedTool, setLockedTool] = useState<number | 'erase' | null>(null);
  const [pencilMode, setPencilMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [generatingTier, setGeneratingTier] = useState<DifficultyTier | 'daily' | null>(null);
  const [activeHint, setActiveHint] = useState<ActiveHint | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const pendingResolvers = useRef(new Map<number, (puzzle: GeneratedPuzzle) => void>());

  // Apply theme CSS variables whenever theme changes
  useEffect(() => {
    applyThemeToDocument(settings.themeId);
    saveSettings(settings);
  }, [settings]);

  // Setup Web Worker for non-blocking generation
  useEffect(() => {
    try {
      const worker = new Worker(new URL('../workers/generator.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const resp = event.data;
        const resolver = pendingResolvers.current.get(resp.id);
        if (resolver && resp.ok) {
          pendingResolvers.current.delete(resp.id);
          resolver(resp.puzzle);
        }
      };
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist active game cleanly
  useEffect(() => {
    saveActiveGame(game);
  }, [game]);

  // Timer tick (pauses cleanly on home screen, when paused, when tab hidden, or when solved)
  useEffect(() => {
    if (screen !== 'game' || !game || game.completed || paused) return;

    const handleVisibility = () => {
      if (document.hidden) setPaused(true);
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const interval = window.setInterval(() => {
      if (document.hidden) return;
      setGame((prev) => {
        if (!prev || prev.completed) return prev;
        return { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
      });
    }, 1000);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [screen, game?.id, game?.completed, paused]);

  const requestPuzzleFromWorker = useCallback(
    (req: WorkerPayload): Promise<GeneratedPuzzle> => {
      const worker = workerRef.current;
      if (!worker) {
        return Promise.resolve(
          req.type === 'daily'
            ? generateDailyPuzzle(req.dateStr)
            : generatePuzzleForTier(req.tier, { usedBankIndices: req.usedBankIndices })
        );
      }
      return new Promise((resolve) => {
        const id = ++reqIdRef.current;
        pendingResolvers.current.set(id, resolve);
        worker.postMessage({ ...req, id } as WorkerRequest);
      });
    },
    []
  );

  const launchGame = useCallback((gen: GeneratedPuzzle) => {
    recordUsedBankIndex(gen.tier, gen.seedLabel);
    const nextGame = buildActiveGame(gen);
    setGame(nextGame);
    setSelectedCell(null);
    setHighlightedDigit(null);
    setLockedTool(null);
    setPencilMode(false);
    setPaused(false);
    setActiveHint(null);
    setScreen('game');

    setStats((prev) => {
      const tierStat = prev[gen.tier];
      const next: StatsMap = {
        ...prev,
        [gen.tier]: {
          ...tierStat,
          played: tierStat.played + 1,
        },
      };
      saveStats(next);
      return next;
    });
  }, []);

  const startNewGame = useCallback(
    async (tier: DifficultyTier) => {
      setGeneratingTier(tier);
      try {
        const usedMap = loadUsedBankIndices();
        const gen = await requestPuzzleFromWorker({
          type: 'generate',
          tier,
          usedBankIndices: usedMap[tier] ?? [],
        });
        launchGame(gen);
      } finally {
        setGeneratingTier(null);
      }
    },
    [launchGame, requestPuzzleFromWorker]
  );

  const startDailyGame = useCallback(async () => {
    setGeneratingTier('daily');
    try {
      const today = getTodayDateString();
      const gen = await requestPuzzleFromWorker({ type: 'daily', dateStr: today });
      launchGame(gen);
    } finally {
      setGeneratingTier(null);
    }
  }, [launchGame, requestPuzzleFromWorker]);

  const startImportedGame = useCallback(
    (raw: string): { ok: true } | { ok: false; error: string } => {
      const res = importCustomPuzzle(raw);
      if (!res.ok) return res;
      launchGame(res.puzzle);
      return { ok: true };
    },
    [launchGame]
  );

  const startPracticePuzzleFromSeed = useCallback(
    (puzzleStr: string, solutionStr: string, techniqueLabel: string) => {
      const transformed = applyIsomorphism(puzzleStr, solutionStr, Math.random);
      const board = parsePuzzleString(transformed.puzzle);
      if (!board) return;
      const grade = gradePuzzle(board, { allowForcingChains: true, verifyUniqueness: false });
      launchGame({
        id: `practice-${Date.now().toString(36)}`,
        puzzle: transformed.puzzle,
        solution: transformed.solution,
        tier: grade.tier,
        grade,
        source: 'bank',
        seedLabel: `Practice • ${techniqueLabel}`,
      });
    },
    [launchGame]
  );

  const openAcademy = useCallback((lessonId: TechniqueId | null = null) => {
    setAcademyLessonId(lessonId);
    setScreen('academy');
  }, []);

  const recordMasteredLesson = useCallback((techniqueId: TechniqueId) => {
    setMasteredLessons(markLessonMastered(techniqueId));
  }, []);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const checkWinAndFinalize = useCallback(
    (nextGame: ActiveGame): ActiveGame => {
      for (let i = 0; i < 81; i++) {
        if (String(nextGame.values[i]) !== nextGame.solution[i]) {
          return nextGame;
        }
      }
      const completedGame: ActiveGame = { ...nextGame, completed: true };

      setStats((prev) => {
        const cur = prev[completedGame.tier];
        const nextStreak = cur.currentStreak + 1;
        const bestSeconds =
          cur.bestSeconds === null
            ? completedGame.elapsedSeconds
            : Math.min(cur.bestSeconds, completedGame.elapsedSeconds);
        const updated: StatsMap = {
          ...prev,
          [completedGame.tier]: {
            ...cur,
            won: cur.won + 1,
            bestSeconds,
            totalSeconds: cur.totalSeconds + completedGame.elapsedSeconds,
            currentStreak: nextStreak,
            bestStreak: Math.max(cur.bestStreak, nextStreak),
          },
        };
        saveStats(updated);
        return updated;
      });

      if (completedGame.source === 'daily' && completedGame.id.startsWith('daily-')) {
        const dateStr = completedGame.id.slice(6);
        setDailyCompleted(markDailyCompleted(dateStr));
      }

      return completedGame;
    },
    []
  );

  const applyValueOrNote = useCallback(
    (cell: number, digit: number, asNote: boolean) => {
      setActiveHint(null);
      setGame((prev) => {
        if (!prev || prev.completed || prev.given[cell]) return prev;

        const nextValues = [...prev.values];
        const nextNotes = [...prev.notes];
        let nextMistakes = prev.mistakes;

        if (asNote) {
          // If cell currently has a placed number, clear it first or ignore? Ignore notes on filled cell.
          if (nextValues[cell] !== 0) return prev;
          const m = bit(digit);
          nextNotes[cell] = (nextNotes[cell]! ^ m);
        } else {
          const sameDigit = nextValues[cell] === digit;
          nextValues[cell] = sameDigit ? 0 : digit;
          if (!sameDigit) {
            nextNotes[cell] = 0;
            if (settings.autoClearNotes) {
              const m = bit(digit);
              for (const peer of PEERS[cell]!) {
                nextNotes[peer] = nextNotes[peer]! & ~m;
              }
            }
            if (settings.checkMistakes && String(digit) !== prev.solution[cell]) {
              nextMistakes++;
            }
          }
        }

        const updated: ActiveGame = {
          ...prev,
          values: nextValues,
          notes: nextNotes,
          mistakes: nextMistakes,
          undoStack: [
            ...prev.undoStack.slice(-59),
            { values: prev.values, notes: prev.notes },
          ],
        };

        return checkWinAndFinalize(updated);
      });
    },
    [checkWinAndFinalize, settings.autoClearNotes, settings.checkMistakes]
  );

  const eraseCell = useCallback((cell: number) => {
    setActiveHint(null);
    setGame((prev) => {
      if (!prev || prev.completed || prev.given[cell]) return prev;
      if (prev.values[cell] === 0 && prev.notes[cell] === 0) return prev;
      const nextValues = [...prev.values];
      const nextNotes = [...prev.notes];
      if (nextValues[cell] !== 0) {
        nextValues[cell] = 0;
      } else {
        nextNotes[cell] = 0;
      }
      return {
        ...prev,
        values: nextValues,
        notes: nextNotes,
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes },
        ],
      };
    });
  }, []);

  const handleCellTap = useCallback(
    (cell: number) => {
      if (!game || paused) return;

      const val = game.values[cell]!;

      // Tapping a filled cell (given or placed): highlight that number across the board!
      if (val !== 0) {
        if (lockedTool === 'erase' && !game.given[cell]) {
          eraseCell(cell);
          return;
        }
        // Tapping same selected filled cell again clears highlight cleanly
        if (selectedCell === cell && highlightedDigit === val && lockedTool === null) {
          setSelectedCell(null);
          setHighlightedDigit(null);
          return;
        }
        setSelectedCell(cell);
        setHighlightedDigit(val);
        setLockedTool(null);
        return;
      }

      // Tapping an EMPTY cell
      if (lockedTool === 'erase') {
        eraseCell(cell);
        return;
      }

      if (typeof lockedTool === 'number') {
        applyValueOrNote(cell, lockedTool, pencilMode);
        setSelectedCell(cell);
        setHighlightedDigit(lockedTool);
        return;
      }

      // Standard cell-first selection
      if (selectedCell === cell) {
        setSelectedCell(null);
        setHighlightedDigit(null);
      } else {
        setSelectedCell(cell);
        setHighlightedDigit(null);
      }
    },
    [applyValueOrNote, eraseCell, game, highlightedDigit, lockedTool, paused, pencilMode, selectedCell]
  );

  const handleDigitTap = useCallback(
    (digit: number) => {
      if (!game || paused) return;

      const selectedIsEditableEmpty =
        selectedCell !== null &&
        !game.given[selectedCell] &&
        game.values[selectedCell] === 0 &&
        lockedTool === null &&
        !settings.digitFirstLock;

      if (selectedIsEditableEmpty && selectedCell !== null) {
        applyValueOrNote(selectedCell, digit, pencilMode);
        setHighlightedDigit(digit);
        return;
      }

      // Digit-first / highlight mode: toggles highlighting & locking this digit
      if (lockedTool === digit) {
        setLockedTool(null);
        setHighlightedDigit(null);
        setSelectedCell(null);
      } else if (highlightedDigit === digit && lockedTool === null && selectedCell !== null && game.values[selectedCell] === digit) {
        // User already highlighted digit via tapping a board cell; tapping same numpad digit locks it for quick placement!
        setLockedTool(digit);
        setSelectedCell(null);
      } else {
        setLockedTool(digit);
        setHighlightedDigit(digit);
        setSelectedCell(null);
      }
    },
    [
      applyValueOrNote,
      game,
      highlightedDigit,
      lockedTool,
      paused,
      pencilMode,
      selectedCell,
      settings.digitFirstLock,
    ]
  );

  const handleEraseTap = useCallback(() => {
    if (!game || paused) return;

    if (
      selectedCell !== null &&
      !game.given[selectedCell] &&
      lockedTool === null &&
      (game.values[selectedCell] !== 0 || game.notes[selectedCell] !== 0)
    ) {
      eraseCell(selectedCell);
      setHighlightedDigit(null);
      return;
    }

    if (lockedTool === 'erase') {
      setLockedTool(null);
    } else {
      setLockedTool('erase');
      setHighlightedDigit(null);
      setSelectedCell(null);
    }
  }, [eraseCell, game, lockedTool, paused, selectedCell]);

  const handleUndo = useCallback(() => {
    setActiveHint(null);
    setGame((prev) => {
      if (!prev || prev.undoStack.length === 0) return prev;
      const last = prev.undoStack[prev.undoStack.length - 1]!;
      return {
        ...prev,
        values: last.values,
        notes: last.notes,
        completed: false,
        undoStack: prev.undoStack.slice(0, -1),
      };
    });
  }, []);

  const handleRestartPuzzle = useCallback(() => {
    setActiveHint(null);
    setSelectedCell(null);
    setHighlightedDigit(null);
    setLockedTool(null);
    setPaused(false);
    setGame((prev) => {
      if (!prev) return prev;
      const values = Array.from({ length: 81 }, (_, i) => Number(prev.puzzle[i] ?? '0'));
      return {
        ...prev,
        values,
        notes: new Array<number>(81).fill(0),
        elapsedSeconds: 0,
        hintsUsed: 0,
        mistakes: 0,
        completed: false,
        undoStack: [],
      };
    });
    showToast('Puzzle restarted');
  }, [showToast]);

  const handleAutoFillCandidates = useCallback(() => {
    setActiveHint(null);
    setGame((prev) => {
      if (!prev || prev.completed) return prev;
      const board = Uint8Array.from(prev.values);
      const cands = computeCandidates(board);
      const nextNotes = Array.from(cands);
      return {
        ...prev,
        notes: nextNotes,
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes },
        ],
      };
    });
    showToast('Candidates filled for all open cells');
  }, [showToast]);

  const handleClearNotes = useCallback(() => {
    setActiveHint(null);
    setGame((prev) => {
      if (!prev || prev.completed) return prev;
      if (prev.notes.every((n) => n === 0)) return prev;
      return {
        ...prev,
        notes: new Array<number>(81).fill(0),
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes },
        ],
      };
    });
    showToast('All notes cleared');
  }, [showToast]);

  const applyActiveHint = useCallback(() => {
    if (!activeHint || !game) return;

    if (activeHint.isErrorWarning) {
      // Remove incorrect entries so player can recover cleanly
      setGame((prev) => {
        if (!prev) return prev;
        const nextValues = prev.values.map((v, i) =>
          v !== 0 && !prev.given[i] && String(v) !== prev.solution[i] ? 0 : v
        );
        return {
          ...prev,
          values: nextValues,
          undoStack: [
            ...prev.undoStack.slice(-59),
            { values: prev.values, notes: prev.notes },
          ],
        };
      });
      setActiveHint(null);
      showToast('Cleared incorrect entries');
      return;
    }

    if (activeHint.isNightmareFallback && activeHint.fallbackCell !== undefined && activeHint.fallbackDigit !== undefined) {
      const cell = activeHint.fallbackCell;
      const digit = activeHint.fallbackDigit;
      setGame((prev) => {
        if (!prev) return prev;
        const nextValues = [...prev.values];
        const nextNotes = [...prev.notes];
        nextValues[cell] = digit;
        nextNotes[cell] = 0;
        if (settings.autoClearNotes) {
          const m = bit(digit);
          for (const p of PEERS[cell]!) nextNotes[p] = nextNotes[p]! & ~m;
        }
        return checkWinAndFinalize({
          ...prev,
          values: nextValues,
          notes: nextNotes,
          hintsUsed: prev.hintsUsed + 1,
          undoStack: [
            ...prev.undoStack.slice(-59),
            { values: prev.values, notes: prev.notes },
          ],
        });
      });
      setSelectedCell(cell);
      setHighlightedDigit(digit);
      setActiveHint(null);
      return;
    }

    const step = activeHint.step;
    if (!step) return;

    setGame((prev) => {
      if (!prev) return prev;
      const nextValues = [...prev.values];
      const nextNotes = [...prev.notes];
      const rawCands = computeCandidates(Uint8Array.from(prev.values));

      for (const { cell, digit } of step.placements) {
        nextValues[cell] = digit;
        nextNotes[cell] = 0;
        if (settings.autoClearNotes) {
          const m = bit(digit);
          for (const p of PEERS[cell]!) nextNotes[p] = nextNotes[p]! & ~m;
        }
      }

      for (const { cell, digit } of step.eliminations) {
        if (nextValues[cell] !== 0) continue;
        // Initialize cell's note mask from legal candidates if empty so elimination is visible & persisted
        const baseMask = nextNotes[cell] !== 0 ? nextNotes[cell]! : rawCands[cell]!;
        nextNotes[cell] = baseMask & ~bit(digit);
      }

      return checkWinAndFinalize({
        ...prev,
        values: nextValues,
        notes: nextNotes,
        hintsUsed: prev.hintsUsed + 1,
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes },
        ],
      });
    });

    if (step.placements.length > 0) {
      const first = step.placements[0]!;
      setSelectedCell(first.cell);
      setHighlightedDigit(first.digit);
    } else if (step.digit) {
      setHighlightedDigit(step.digit);
    }
    setActiveHint(null);
  }, [activeHint, checkWinAndFinalize, game, settings.autoClearNotes, showToast]);

  const advanceHintStage = useCallback(() => {
    setActiveHint((prev) => {
      if (!prev || prev.isErrorWarning || prev.isNightmareFallback || !prev.step) return prev;
      if (prev.stage === 1) {
        const w = prev.step.visual?.walkthrough;
        const stage2Msg = w && w.length >= 2 ? `${w[0]!.text} ${w[1]!.text}` : prev.step.description;
        return { ...prev, stage: 2, message: stage2Msg };
      }
      if (prev.stage === 2) {
        return { ...prev, stage: 3, message: prev.step.description };
      }
      return prev;
    });
  }, []);

  const handleHintTap = useCallback(() => {
    if (!game || game.completed || paused) return;

    // Progressive 3-stage coach: Stage 1 (Nudge) -> Stage 2 (Visual Pattern) -> Stage 3 (Full Proof) -> Apply!
    if (activeHint) {
      if (activeHint.isErrorWarning || activeHint.isNightmareFallback || activeHint.stage >= 3) {
        applyActiveHint();
      } else {
        advanceHintStage();
      }
      return;
    }

    // Check if player placed any wrong digits first
    const wrongCells: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (game.values[i] !== 0 && String(game.values[i]) !== game.solution[i]) {
        wrongCells.push(i);
      }
    }
    if (wrongCells.length > 0) {
      setActiveHint({
        step: {
          technique: 'full-house',
          name: 'Board Conflict',
          tier: 'easy',
          score: 0,
          description: '',
          focusCells: wrongCells,
          secondaryCells: [],
          placements: [],
          eliminations: [],
        },
        stage: 3,
        isErrorWarning: true,
        title: `${wrongCells.length} Incorrect ${wrongCells.length === 1 ? 'Entry' : 'Entries'}`,
        message: `Highlighted ${wrongCells.length === 1 ? 'cell conflicts' : 'cells conflict'} with the unique solution. Tap Apply to clear ${wrongCells.length === 1 ? 'it' : 'them'}.`,
      });
      return;
    }

    const board = Uint8Array.from(game.values);
    const rawCands = computeCandidates(board);
    const effectiveCands = new Uint16Array(81);
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) {
        effectiveCands[i] = 0;
        continue;
      }
      const trueBit = bit(Number(game.solution[i]));
      const playerNote = game.notes[i]!;
      if (playerNote !== 0 && (playerNote & rawCands[i]! & trueBit) !== 0) {
        effectiveCands[i] = rawCands[i]! & playerNote;
      } else {
        effectiveCands[i] = rawCands[i]!;
      }
    }

    const state = createSolverState(board, effectiveCands);
    const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });

    if (step) {
      if (step.digit) setHighlightedDigit(step.digit);
      // Singles start straight at Stage 2/3; advanced techniques start at Stage 1 (Nudge) so player can spot it first!
      const isBasic = step.score <= 20;
      setActiveHint({
        step,
        stage: isBasic ? 3 : 1,
        title: step.name,
        message: isBasic ? step.description : (step.nudge ?? step.description),
      });
      return;
    }

    // Nightmare-class fallback
    let bestCell = -1;
    let bestCnt = 10;
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const cnt = popcount(effectiveCands[i]!);
      if (cnt < bestCnt) {
        bestCnt = cnt;
        bestCell = i;
      }
    }
    if (bestCell !== -1) {
      const digit = Number(game.solution[bestCell]);
      setActiveHint({
        step: {
          technique: 'nightmare',
          name: 'Nightmare Deduction',
          tier: 'inhuman',
          score: 900,
          description: '',
          focusCells: [bestCell],
          secondaryCells: [],
          digit,
          placements: [{ cell: bestCell, digit }],
          eliminations: [],
        },
        stage: 3,
        isNightmareFallback: true,
        fallbackCell: bestCell,
        fallbackDigit: digit,
        title: 'Deep Nightmare Step',
        message: `Requires multi-layer forcing chains. ${cellLabel(bestCell)} resolves to ${digit}.`,
      });
    }
  }, [activeHint, advanceHintStage, applyActiveHint, game, paused]);

  // Derived remaining counts for digits 1..9
  const remainingCounts = useMemo(() => {
    const counts = new Array<number>(10).fill(9);
    if (!game) return counts;
    for (let i = 0; i < 81; i++) {
      const v = game.values[i]!;
      if (v >= 1 && v <= 9) {
        counts[v] = Math.max(0, counts[v]! - 1);
      }
    }
    return counts;
  }, [game]);

  // Derived conflict cell set (peer duplicates + optional solution errors)
  const conflictCells = useMemo(() => {
    const set = new Set<number>();
    if (!game) return set;
    if (settings.showConflicts) {
      for (let i = 0; i < 81; i++) {
        const v = game.values[i]!;
        if (v === 0) continue;
        for (const peer of PEERS[i]!) {
          if (game.values[peer] === v) {
            set.add(i);
            set.add(peer);
          }
        }
      }
    }
    if (settings.checkMistakes) {
      for (let i = 0; i < 81; i++) {
        const v = game.values[i]!;
        if (v !== 0 && !game.given[i] && String(v) !== game.solution[i]) {
          set.add(i);
        }
      }
    }
    return set;
  }, [game, settings.checkMistakes, settings.showConflicts]);

  // Keyboard shortcuts for desktop / tablet play
  useEffect(() => {
    if (screen !== 'game' || !game || paused) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleDigitTap(Number(e.key));
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleEraseTap();
        return;
      }

      if (e.key.toLowerCase() === 'n' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setPencilMode((m) => !m);
        return;
      }

      if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        handleHintTap();
        return;
      }

      if (e.key === 'Escape') {
        setSelectedCell(null);
        setHighlightedDigit(null);
        setLockedTool(null);
        setActiveHint(null);
        return;
      }

      const moveMap: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      };
      const delta = moveMap[e.key];
      if (delta) {
        e.preventDefault();
        const cur = selectedCell ?? 40;
        const r = (Math.floor(cur / 9) + delta[0] + 9) % 9;
        const c = ((cur % 9) + delta[1] + 9) % 9;
        const nextCell = r * 9 + c;
        setSelectedCell(nextCell);
        const v = game.values[nextCell]!;
        setHighlightedDigit(v !== 0 ? v : null);
        setLockedTool(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, handleDigitTap, handleEraseTap, handleHintTap, handleUndo, paused, screen, selectedCell]);

  return {
    screen,
    setScreen,
    game,
    settings,
    updateSettings,
    stats,
    dailyCompleted,
    masteredLessons,
    academyLessonId,
    setAcademyLessonId,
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
  };
}
