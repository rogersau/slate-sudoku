import { generateDailyPuzzle, generatePuzzleForTier } from '../engine/generator';
import type { DifficultyTier, GeneratedPuzzle } from '../engine/types';

export type WorkerPayload =
  | { type: 'generate'; tier: DifficultyTier; usedBankIndices?: number[] }
  | { type: 'daily'; dateStr: string };

export type WorkerRequest = WorkerPayload & { id: number };

export type WorkerResponse =
  | { id: number; ok: true; puzzle: GeneratedPuzzle }
  | { id: number; ok: false; error: string };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    const puzzle =
      msg.type === 'daily'
        ? generateDailyPuzzle(msg.dateStr)
        : generatePuzzleForTier(msg.tier, { usedBankIndices: msg.usedBankIndices });
    const resp: WorkerResponse = { id: msg.id, ok: true, puzzle };
    self.postMessage(resp);
  } catch (err) {
    const resp: WorkerResponse = {
      id: msg.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(resp);
  }
};
