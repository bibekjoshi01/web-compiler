import type { Output, RunResult } from './runner'

/** Slots in the shared Int32Array that both sides can touch while Python is busy. */
export const INTERRUPT = 0 // Set to 2 (SIGINT) to stop Python.
export const WAKE = 1 // Bumped to wake a sleeping worker.
export const INPUT_STATE = 2 // One of the INPUT_* values below.
export const INPUT_LENGTH = 3
export const ACKED = 4 // Messages the page has finished displaying.
export const CONTROL_SLOTS = 8

export const INPUT_WAITING = 0
export const INPUT_READY = 1
export const INPUT_EOF = 2

export const INPUT_BYTES = 256 * 1024

/** `data` is null for a folder. */
export interface FileChange { path: string; data: Uint8Array | null; removed?: boolean }

export type ToWorker =
  | { type: 'start'; base: string; shared: SharedArrayBuffer; packages: string[] }
  | { type: 'prepare'; code: string }
  | { type: 'exec'; mode: 'script' | 'shell' | 'cell'; code: string; name: string; count: number; files: FileChange[] }

export type FromWorker =
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'progress'; text: string }
  | { type: 'output'; output: Output }
  | { type: 'clear' }
  | { type: 'input' }
  | { type: 'files'; changes: FileChange[] }
  | { type: 'installed'; packages: string[] }
  | { type: 'crashed'; hint: string }
  | { type: 'done'; result: RunResult }
