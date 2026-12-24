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
import type {
  AcademyProgress,
  ActiveGame,
  ActiveHint,
  GameSettings,
  GameSlot,
  InteractionState,
  StatsMap,
} from '../types/game';
import type { WorkerPayload, WorkerRequest, WorkerResponse } from '../workers/generator.worker';
import {
  loadAcademyProgress,
  loadDailyCompleted,
  loadLastDifficulty,
  loadSavedGame,
  loadSettings,
  loadStats,
  loadUsedBankIndices,
  markDailyCompleted,
  recordUnaidedDrillSuccess,
  recordUsedBankIndex,
  saveGameSlot,
  saveLastDifficulty,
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

function buildActiveGame(gen: GeneratedPuzzle, slot: GameSlot): ActiveGame {
  const values = Array.from({ length: 81 }, (_, i) => Number(gen.puzzle[i] ?? '0'));
  const given = values.map((v) => v !== 0);
  const notes = new Array<number>(81).fill(0);
  const provenElims = new Array<number>(81).fill(0);

  return {
    id: gen.id,
    slot,
    puzzle: gen.puzzle,
    solution: gen.solution,
    tier: gen.tier,
    grade: gen.grade,
    source: gen.source,
    seedLabel: gen.seedLabel,
    given,
    values,
    notes,
    provenElims,
    elapsedSeconds: 0,
    hintsUsed: 0,
    mistakes: 0,
    completed: false,
    undoStack: [],
  };
}

function isBoardCompleteAndCorrect(values: number[], solution: string): boolean {
  for (let i = 0; i < 81; i++) {
    if (String(values[i]) !== solution[i]) return false;
  }
  return true;
}

export function useSudokuGame(suspendHotkeys = false) {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [stats, setStats] = useState<StatsMap>(() => loadStats());
  const [dailyCompleted, setDailyCompleted] = useState<string[]>(() => loadDailyCompleted());
  const [academyProgress, setAcademyProgress] = useState<AcademyProgress>(() => loadAcademyProgress());
  const [lastDifficulty, setLastDifficulty] = useState<DifficultyTier | null>(() => loadLastDifficulty());

  // Keep independent slots so Daily / Academy Practice never overwrite an unfinished main game!
  const [savedMainGame, setSavedMainGame] = useState<ActiveGame | null>(() => loadSavedGame('main'));
  const [savedDailyGame, setSavedDailyGame] = useState<ActiveGame | null>(() => {
    const d = loadSavedGame('daily');
    return d && d.id === `daily-${getTodayDateString()}` ? d : null;
  });

  const [game, setGame] = useState<ActiveGame | null>(() => loadSavedGame('main'));
  const [screen, setScreen] = useState<ScreenView>(() => (loadSavedGame('main') ? 'game' : 'home'));
  const [academyLessonId, setAcademyLessonId] = useState<TechniqueId | null>(null);

  // Single explicit source of truth for board/keypad interaction!
  const [interaction, setInteraction] = useState<InteractionState>({ kind: 'idle' });
  const [pencilMode, setPencilMode] = useState(false);
  const [paused, setPaused] = useState(false);
  const [generatingTier, setGeneratingTier] = useState<DifficultyTier | 'daily' | null>(null);
  const [activeHint, setActiveHint] = useState<ActiveHint | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const latestGenTokenRef = useRef(0);
  const recordedWinIdsRef = useRef(new Set<string>());
  const gameRef = useRef<ActiveGame | null>(game);
  gameRef.current = game;

  const pendingRequests = useRef(
    new Map<number, { resolve: (puzzle: GeneratedPuzzle) => void; reject: (err: Error) => void }>()
  );

  // Derived selection / highlight / lock state — never drift!
  const selectedCell = interaction.kind === 'cell' ? interaction.cell : null;
  const lockedDigit = interaction.kind === 'locked' ? interaction.digit : null;
  const highlightedDigit = useMemo(() => {
    if (interaction.kind === 'inspect' || interaction.kind === 'locked') {
      return interaction.digit;
    }
    if (interaction.kind === 'cell' && game) {
      const val = game.values[interaction.cell] ?? 0;
      return val !== 0 ? val : null;
    }
    return null;
  }, [game, interaction]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Apply theme & persist settings
  useEffect(() => {
    applyThemeToDocument(settings.themeId);
    saveSettings(settings);
  }, [settings]);

  // Setup Web Worker with proper error rejection & cleanup
  useEffect(() => {
    try {
      const worker = new Worker(new URL('../workers/generator.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const resp = event.data;
        const entry = pendingRequests.current.get(resp.id);
        if (!entry) return;
        pendingRequests.current.delete(resp.id);
        if (resp.ok) entry.resolve(resp.puzzle);
        else entry.reject(new Error(resp.error || 'Puzzle generation failed'));
      };
      worker.onerror = (err) => {
        for (const [, entry] of pendingRequests.current) {
          entry.reject(new Error(err.message || 'Generator worker error'));
        }
        pendingRequests.current.clear();
      };
      workerRef.current = worker;
      return () => {
        for (const [, entry] of pendingRequests.current) {
          entry.reject(new Error('Generator worker stopped'));
        }
        pendingRequests.current.clear();
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      return undefined;
    }
  }, []);

  // Persist current game slot immediately on board edits (not every 1s clock tick!)
  const persistCurrentSlot = useCallback((g: ActiveGame | null) => {
    if (!g) return;
    if (g.slot === 'main') {
      setSavedMainGame(g.completed ? null : g);
      saveGameSlot(g.completed ? null : g, 'main');
    } else if (g.slot === 'daily') {
      setSavedDailyGame(g.completed ? null : g);
      saveGameSlot(g.completed ? null : g, 'daily');
    }
  }, []);

  // Persist whenever board content / completion / undo length changes
  useEffect(() => {
    if (!game) return;
    persistCurrentSlot(game);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, game?.values, game?.notes, game?.provenElims, game?.completed, game?.hintsUsed]);

  // Checkpoint elapsed time every 10s + on pagehide/visibilitychange
  useEffect(() => {
    if (!game || game.completed) return;
    if (game.elapsedSeconds > 0 && game.elapsedSeconds % 10 === 0) {
      persistCurrentSlot(game);
    }
  }, [game?.elapsedSeconds, game?.completed, persistCurrentSlot]);

  useEffect(() => {
    const flush = () => {
      if (gameRef.current) persistCurrentSlot(gameRef.current);
    };
    const onVis = () => {
      if (document.hidden) {
        flush();
        setPaused(true);
      }
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [persistCurrentSlot]);

  // Idempotent win completion side-effect (StrictMode safe — completely outside state updaters!)
  useEffect(() => {
    if (!game || !game.completed) return;
    if (recordedWinIdsRef.current.has(game.id)) return;
    recordedWinIdsRef.current.add(game.id);

    setStats((prev) => {
      const cur = prev[game.tier];
      const nextStreak = cur.currentStreak + 1;
      const bestSeconds =
        cur.bestSeconds === null
          ? game.elapsedSeconds
          : Math.min(cur.bestSeconds, game.elapsedSeconds);
      const updated: StatsMap = {
        ...prev,
        [game.tier]: {
          ...cur,
          won: cur.won + 1,
          bestSeconds,
          totalSeconds: cur.totalSeconds + game.elapsedSeconds,
          currentStreak: nextStreak,
          bestStreak: Math.max(cur.bestStreak, nextStreak),
        },
      };
      saveStats(updated);
      return updated;
    });

    if (game.source === 'daily' && game.id.startsWith('daily-')) {
      const dateStr = game.id.slice(6);
      setDailyCompleted(markDailyCompleted(dateStr));
    }
  }, [game?.id, game?.completed, game?.tier, game?.elapsedSeconds, game?.source]);

  // Timer tick (pauses on home/academy, when paused, hidden, modal open, or completed)
  useEffect(() => {
    if (screen !== 'game' || !game || game.completed || paused || suspendHotkeys) return;

    const interval = window.setInterval(() => {
      if (document.hidden) return;
      setGame((prev) => {
        if (!prev || prev.completed) return prev;
        return { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [screen, game?.id, game?.completed, paused, suspendHotkeys]);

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
      return new Promise((resolve, reject) => {
        const id = ++reqIdRef.current;
        pendingRequests.current.set(id, { resolve, reject });
        worker.postMessage({ ...req, id } as WorkerRequest);
      });
    },
    []
  );

  const launchGame = useCallback(
    (gen: GeneratedPuzzle, slot: GameSlot) => {
      // Flush current active slot before switching so unfinished main game is never lost!
      if (gameRef.current) persistCurrentSlot(gameRef.current);

      recordUsedBankIndex(gen.tier, gen.seedLabel);
      if (slot === 'main') {
        saveLastDifficulty(gen.tier);
        setLastDifficulty(gen.tier);
      }

      const nextGame = buildActiveGame(gen, slot);
      setGame(nextGame);
      setInteraction({ kind: 'idle' });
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
    },
    [persistCurrentSlot]
  );

  const startNewGame = useCallback(
    async (tier: DifficultyTier) => {
      const token = ++latestGenTokenRef.current;
      setGeneratingTier(tier);
      try {
        const usedMap = loadUsedBankIndices();
        const gen = await requestPuzzleFromWorker({
          type: 'generate',
          tier,
          usedBankIndices: usedMap[tier] ?? [],
        });
        if (latestGenTokenRef.current !== token) return; // Ignore stale response!
        launchGame(gen, 'main');
      } catch {
        if (latestGenTokenRef.current === token) {
          showToast('Could not generate puzzle — please try again');
        }
      } finally {
        if (latestGenTokenRef.current === token) {
          setGeneratingTier(null);
        }
      }
    },
    [launchGame, requestPuzzleFromWorker, showToast]
  );

  const startDailyGame = useCallback(async () => {
    const today = getTodayDateString();
    // Resume unfinished daily puzzle cleanly if already started today!
    if (savedDailyGame && savedDailyGame.id === `daily-${today}` && !savedDailyGame.completed) {
      if (gameRef.current) persistCurrentSlot(gameRef.current);
      setGame(savedDailyGame);
      setInteraction({ kind: 'idle' });
      setActiveHint(null);
      setPaused(false);
      setScreen('game');
      return;
    }

    const token = ++latestGenTokenRef.current;
    setGeneratingTier('daily');
    try {
      const gen = await requestPuzzleFromWorker({ type: 'daily', dateStr: today });
      if (latestGenTokenRef.current !== token) return;
      launchGame(gen, 'daily');
    } catch {
      if (latestGenTokenRef.current === token) {
        showToast('Could not load today’s puzzle — please try again');
      }
    } finally {
      if (latestGenTokenRef.current === token) {
        setGeneratingTier(null);
      }
    }
  }, [launchGame, persistCurrentSlot, requestPuzzleFromWorker, savedDailyGame, showToast]);

  const resumeMainGame = useCallback(() => {
    const target =
      game && game.slot === 'main' && !game.completed
        ? game
        : savedMainGame && !savedMainGame.completed
        ? savedMainGame
        : null;
    if (!target) return;
    setGame(target);
    setPaused(false);
    setScreen('game');
  }, [game, savedMainGame]);

  const startImportedGame = useCallback(
    (raw: string): { ok: true } | { ok: false; error: string } => {
      const res = importCustomPuzzle(raw);
      if (!res.ok) return res;
      // Launch imported puzzle in practice slot so unfinished main game is protected!
      launchGame(res.puzzle, 'practice');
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
      // Practice slot protects any unfinished main game!
      launchGame(
        {
          id: `practice-${Date.now().toString(36)}`,
          puzzle: transformed.puzzle,
          solution: transformed.solution,
          tier: grade.tier,
          grade,
          source: 'bank',
          seedLabel: `Practice • ${techniqueLabel}`,
        },
        'practice'
      );
    },
    [launchGame]
  );

  const openAcademy = useCallback((lessonId: TechniqueId | null = null) => {
    if (gameRef.current) persistCurrentSlot(gameRef.current);
    setAcademyLessonId(lessonId);
    setScreen('academy');
  }, [persistCurrentSlot]);

  const recordDrillSuccess = useCallback((techniqueId: TechniqueId, unaided: boolean) => {
    if (!unaided) return;
    setAcademyProgress(recordUnaidedDrillSuccess(techniqueId));
  }, []);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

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
  }, [game?.values]);

  // Derived conflict cell set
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
  }, [game?.values, game?.given, game?.solution, settings.checkMistakes, settings.showConflicts]);

  const applyValueOrNote = useCallback(
    (cell: number, digit: number, asNote: boolean) => {
      setActiveHint(null);
      setGame((prev) => {
        if (!prev || prev.completed || prev.given[cell]) return prev;

        const nextValues = [...prev.values];
        const nextNotes = [...prev.notes];
        const nextProven = [...prev.provenElims];
        let nextMistakes = prev.mistakes;

        if (asNote) {
          if (nextValues[cell] !== 0) return prev;
          nextNotes[cell] = nextNotes[cell]! ^ bit(digit);
        } else {
          // Guard against placing a 10th copy of an already-completed digit
          if (nextValues[cell] !== digit) {
            let countOfDigit = 0;
            for (let i = 0; i < 81; i++) {
              if (nextValues[i] === digit) countOfDigit++;
            }
            if (countOfDigit >= 9) return prev;
          }

          if (nextValues[cell] === digit) return prev; // Predictable: X erases, tapping same digit keeps entry

          const hadWrongValue = nextValues[cell] !== 0;
          nextValues[cell] = digit;
          nextNotes[cell] = 0;
          nextProven[cell] = 0;

          // If user replaced an earlier entry, reset provenElims so hints recompute cleanly from legal board
          if (hadWrongValue) {
            nextProven.fill(0);
          }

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

        const completed = !asNote && isBoardCompleteAndCorrect(nextValues, prev.solution);

        return {
          ...prev,
          values: nextValues,
          notes: nextNotes,
          provenElims: nextProven,
          mistakes: nextMistakes,
          completed,
          undoStack: [
            ...prev.undoStack.slice(-59),
            { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
          ],
        };
      });
    },
    [settings.autoClearNotes, settings.checkMistakes]
  );

  const eraseCell = useCallback((cell: number) => {
    setActiveHint(null);
    setGame((prev) => {
      if (!prev || prev.completed || prev.given[cell]) return prev;
      if (prev.values[cell] === 0 && prev.notes[cell] === 0) return prev;
      const nextValues = [...prev.values];
      const nextNotes = [...prev.notes];
      const nextProven = [...prev.provenElims];
      if (nextValues[cell] !== 0) {
        nextValues[cell] = 0;
        nextProven.fill(0); // Reset solver provenElims cleanly when removing a placed digit
      } else {
        nextNotes[cell] = 0;
      }
      return {
        ...prev,
        values: nextValues,
        notes: nextNotes,
        provenElims: nextProven,
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
        ],
      };
    });
  }, []);

  // =========================================================================
  // PREDICTABLE, STRAIGHTFORWARD INTERACTION HANDLERS
  // =========================================================================

  const handleCellTap = useCallback(
    (cell: number) => {
      if (!game || paused || game.completed) return;

      const val = game.values[cell]!;

      // Tapping a filled cell: always inspect/highlight that number (never arms placement!)
      if (val !== 0) {
        if (interaction.kind === 'cell' && interaction.cell === cell) {
          setInteraction({ kind: 'idle' });
        } else {
          setInteraction({ kind: 'cell', cell });
        }
        return;
      }

      // Tapping an empty cell while a digit is explicitly LOCKED -> rapid entry!
      if (interaction.kind === 'locked') {
        const d = interaction.digit;
        if (!pencilMode && (remainingCounts[d] ?? 0) === 0) {
          showToast(`All nine ${d}s are already placed`);
          return;
        }
        applyValueOrNote(cell, d, pencilMode);
        return;
      }

      // Standard cell selection
      if (interaction.kind === 'cell' && interaction.cell === cell) {
        setInteraction({ kind: 'idle' });
      } else {
        setInteraction({ kind: 'cell', cell });
      }
    },
    [applyValueOrNote, game, interaction, paused, pencilMode, remainingCounts, showToast]
  );

  const handleDigitTap = useCallback(
    (digit: number) => {
      if (!game || paused || game.completed) return;

      // Editable cell selected -> enter or replace!
      if (interaction.kind === 'cell' && !game.given[interaction.cell]) {
        if (!pencilMode && game.values[interaction.cell] !== digit && (remainingCounts[digit] ?? 0) === 0) {
          showToast(`All nine ${digit}s are already placed`);
          return;
        }
        applyValueOrNote(interaction.cell, digit, pencilMode);
        return;
      }

      // Tapping an already-locked digit -> unlock!
      if (interaction.kind === 'locked' && interaction.digit === digit) {
        setInteraction({ kind: 'idle' });
        return;
      }

      // Optional power-user preference: single tap locks digit for multi-cell entry
      if (settings.tapToLockDigit) {
        setInteraction({ kind: 'locked', digit });
        return;
      }

      // Default straightforward behavior: tapping a keypad digit without an editable cell
      // ONLY inspects/highlights that digit (never arms placement accidentally!)
      if (interaction.kind === 'inspect' && interaction.digit === digit) {
        setInteraction({ kind: 'idle' });
      } else {
        setInteraction({ kind: 'inspect', digit });
      }
    },
    [applyValueOrNote, game, interaction, paused, pencilMode, remainingCounts, settings.tapToLockDigit, showToast]
  );

  const handleDigitLongPress = useCallback(
    (digit: number) => {
      if (!game || paused || game.completed) return;
      if (interaction.kind === 'locked' && interaction.digit === digit) {
        setInteraction({ kind: 'idle' });
      } else {
        setInteraction({ kind: 'locked', digit });
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore
          }
        }
        showToast(`Locked ${digit} for repeated entry — tap ${digit} again to unlock`);
      }
    },
    [game, interaction, paused, showToast]
  );

  const handleEraseTap = useCallback(() => {
    if (!game || paused || game.completed) return;
    if (interaction.kind === 'cell' && !game.given[interaction.cell]) {
      eraseCell(interaction.cell);
      return;
    }
    if (interaction.kind === 'locked' || interaction.kind === 'inspect') {
      setInteraction({ kind: 'idle' });
    }
  }, [eraseCell, game, interaction, paused]);

  const handleUndo = useCallback(() => {
    if (!game || paused || game.completed || game.undoStack.length === 0) return;
    setActiveHint(null);
    setInteraction({ kind: 'idle' });
    setGame((prev) => {
      if (!prev || prev.undoStack.length === 0) return prev;
      const last = prev.undoStack[prev.undoStack.length - 1]!;
      return {
        ...prev,
        values: last.values,
        notes: last.notes,
        provenElims: last.provenElims,
        completed: false,
        undoStack: prev.undoStack.slice(0, -1),
      };
    });
  }, [game, paused]);

  const handleRestartPuzzle = useCallback(() => {
    setActiveHint(null);
    setInteraction({ kind: 'idle' });
    setPaused(false);
    setGame((prev) => {
      if (!prev) return prev;
      const values = Array.from({ length: 81 }, (_, i) => Number(prev.puzzle[i] ?? '0'));
      return {
        ...prev,
        values,
        notes: new Array<number>(81).fill(0),
        provenElims: new Array<number>(81).fill(0),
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
      const raw = computeCandidates(board);
      const nextNotes = Array.from(raw, (mask, i) => mask & ~prev.provenElims[i]!);
      return {
        ...prev,
        notes: nextNotes,
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
        ],
      };
    });
    showToast('Filled all legal candidates');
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
          { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
        ],
      };
    });
    showToast('Cleared all notes');
  }, [showToast]);

  // =========================================================================
  // TRUTHFUL, PROGRESSIVE 3-STAGE HINT COACH (NEVER SILENTLY APPLIES!)
  // =========================================================================

  const applyActiveHint = useCallback(() => {
    if (!activeHint || !game || game.completed) return;

    if (activeHint.isErrorWarning) {
      setGame((prev) => {
        if (!prev) return prev;
        const nextValues = prev.values.map((v, i) =>
          v !== 0 && !prev.given[i] && String(v) !== prev.solution[i] ? 0 : v
        );
        return {
          ...prev,
          values: nextValues,
          provenElims: new Array<number>(81).fill(0),
          undoStack: [
            ...prev.undoStack.slice(-59),
            { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
          ],
        };
      });
      setInteraction({ kind: 'idle' });
      setActiveHint(null);
      showToast('Cleared conflicting entries');
      return;
    }

    if (
      activeHint.isUnresolvedFallback &&
      activeHint.fallbackCell !== undefined &&
      activeHint.fallbackDigit !== undefined
    ) {
      const cell = activeHint.fallbackCell;
      const digit = activeHint.fallbackDigit;
      setGame((prev) => {
        if (!prev) return prev;
        const nextValues = [...prev.values];
        const nextNotes = [...prev.notes];
        const nextProven = [...prev.provenElims];
        nextValues[cell] = digit;
        nextNotes[cell] = 0;
        nextProven[cell] = 0;
        if (settings.autoClearNotes) {
          const m = bit(digit);
          for (const p of PEERS[cell]!) nextNotes[p] = nextNotes[p]! & ~m;
        }
        return {
          ...prev,
          values: nextValues,
          notes: nextNotes,
          provenElims: nextProven,
          hintsUsed: prev.hintsUsed + 1,
          completed: isBoardCompleteAndCorrect(nextValues, prev.solution),
          undoStack: [
            ...prev.undoStack.slice(-59),
            { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
          ],
        };
      });
      setInteraction({ kind: 'cell', cell });
      setActiveHint(null);
      return;
    }

    const step = activeHint.step;
    if (!step) return;

    setGame((prev) => {
      if (!prev) return prev;
      const nextValues = [...prev.values];
      const nextNotes = [...prev.notes];
      const nextProven = [...prev.provenElims];
      const rawCands = computeCandidates(Uint8Array.from(prev.values));

      for (const { cell, digit } of step.placements) {
        nextValues[cell] = digit;
        nextNotes[cell] = 0;
        nextProven[cell] = 0;
        if (settings.autoClearNotes) {
          const m = bit(digit);
          for (const p of PEERS[cell]!) nextNotes[p] = nextNotes[p]! & ~m;
        }
      }

      for (const { cell, digit } of step.eliminations) {
        if (nextValues[cell] !== 0) continue;
        const m = bit(digit);
        nextProven[cell] = nextProven[cell]! | m;
        const baseMask = nextNotes[cell] !== 0 ? nextNotes[cell]! : (rawCands[cell]! & ~prev.provenElims[cell]!);
        nextNotes[cell] = baseMask & ~m;
      }

      return {
        ...prev,
        values: nextValues,
        notes: nextNotes,
        provenElims: nextProven,
        hintsUsed: prev.hintsUsed + 1,
        completed: isBoardCompleteAndCorrect(nextValues, prev.solution),
        undoStack: [
          ...prev.undoStack.slice(-59),
          { values: prev.values, notes: prev.notes, provenElims: prev.provenElims },
        ],
      };
    });

    // Clear stale armed digits cleanly after applying a hint
    setInteraction(
      step.placements.length > 0
        ? { kind: 'cell', cell: step.placements[0]!.cell }
        : { kind: 'idle' }
    );
    setActiveHint(null);
  }, [activeHint, game, settings.autoClearNotes, showToast]);

  const advanceHintStage = useCallback(() => {
    setActiveHint((prev) => {
      if (!prev || prev.isErrorWarning || prev.isUnresolvedFallback || !prev.step) return prev;
      const w = prev.step.visual?.walkthrough;
      if (prev.stage === 1) {
        const msg = w && w.length >= 2 ? w[1]!.text : prev.step.description;
        return { ...prev, stage: 2, message: msg };
      }
      if (prev.stage === 2) {
        const msg = w && w.length >= 3 ? w[2]!.text : prev.step.description;
        return { ...prev, stage: 3, message: msg };
      }
      return prev;
    });
  }, []);

  const handleHintTap = useCallback(() => {
    if (!game || game.completed || paused) return;

    // Never silently apply! Lightbulb toggles/advances Stage 1 -> 2 -> 3 only.
    if (activeHint) {
      if (activeHint.stage < 3 && !activeHint.isErrorWarning && !activeHint.isUnresolvedFallback) {
        advanceHintStage();
      } else {
        setActiveHint(null);
      }
      return;
    }

    // Clear locked digit so a hint never leaves an old digit armed
    setInteraction({ kind: 'idle' });

    // Check for mistakes first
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
          name: 'Mistake on Board',
          tier: 'easy',
          score: 0,
          description: '',
          focusCells: wrongCells,
          secondaryCells: [],
          placements: [],
          eliminations: [],
          visual: { resultCells: wrongCells },
        },
        stage: 3,
        isErrorWarning: true,
        title: `${wrongCells.length} ${wrongCells.length === 1 ? 'entry disagrees' : 'entries disagree'} with the solution`,
        message: `Highlighted ${wrongCells.length === 1 ? 'square' : 'squares'} cannot be right. Clear ${wrongCells.length === 1 ? 'it' : 'them'} to continue logically.`,
      });
      return;
    }

    // Compute truthful solver candidates ONLY from placed digits + proven hint eliminations (NEVER player notes!)
    const board = Uint8Array.from(game.values);
    const rawCands = computeCandidates(board);
    const logicalCands = new Uint16Array(81);
    for (let i = 0; i < 81; i++) {
      logicalCands[i] = board[i] === 0 ? (rawCands[i]! & ~game.provenElims[i]!) : 0;
    }

    const state = createSolverState(board, logicalCands);
    const step = findNextStep(state, { allowForcingChains: true, assumeUnique: true });

    if (step) {
      // Every hint starts gently at Stage 1 (Look here) so the player can spot it themselves!
      setActiveHint({
        step,
        stage: 1,
        title: step.name,
        message: step.nudge ?? step.description,
      });
      return;
    }

    // Honest fallback when the solver cannot construct a single-step proof
    let bestCell = -1;
    let bestCnt = 10;
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const cnt = popcount(logicalCands[i]!);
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
          name: 'No Logical Step Found',
          tier: 'inhuman',
          score: 900,
          description: '',
          focusCells: [bestCell],
          secondaryCells: [],
          digit,
          placements: [{ cell: bestCell, digit }],
          eliminations: [],
          visual: { resultCells: [bestCell] },
        },
        stage: 3,
        isUnresolvedFallback: true,
        fallbackCell: bestCell,
        fallbackDigit: digit,
        title: 'No simple proof found',
        message: `I couldn’t find another single-step logical proof here. Reveal ${cellLabel(bestCell)}?`,
      });
    }
  }, [activeHint, advanceHintStage, game, paused]);

  // Global keyboard shortcuts (cleanly suspended when modals/dialogs, pause, or win are open!)
  useEffect(() => {
    if (screen !== 'game' || !game || game.completed || paused || suspendHotkeys) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        if (e.shiftKey) handleDigitLongPress(Number(e.key));
        else handleDigitTap(Number(e.key));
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
        setInteraction({ kind: 'idle' });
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
        setInteraction({ kind: 'cell', cell: r * 9 + c });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    game,
    handleDigitLongPress,
    handleDigitTap,
    handleEraseTap,
    handleHintTap,
    handleUndo,
    paused,
    screen,
    selectedCell,
    suspendHotkeys,
  ]);

  return {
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
    setAcademyLessonId,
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
  };
}
