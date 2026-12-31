import { demoRunner } from './demo'
import type { Runner } from './runner'

/** `?demo` plays scripted output so every UI state can be reviewed without an engine. */
export const isDemo = new URLSearchParams(location.search).has('demo')

const notConnected: Runner = {
  available: false,
  restart: async () => {},
  run: async () => ({
    status: 'unavailable',
    message: 'The Python engine is not connected yet. It comes in the next stage.',
  }),
}

// Next stage: replace `notConnected` with the real engine.
export const runner: Runner = isDemo ? demoRunner : notConnected
