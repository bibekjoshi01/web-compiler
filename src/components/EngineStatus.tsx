import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Runner } from '../engine/runner'
import { formatTime } from '../lib/time'

const states = {
  idle: ['off', 'Python is off'],
  loading: ['busy', 'Loading Python…'],
  ready: ['ready', 'Python ready'],
  failed: ['failed', 'Python unavailable'],
}

export function EngineStatus({ runner, busy, waiting, progress }: { runner: Runner; busy: boolean; waiting?: boolean; progress?: string }) {
  const state = useSyncExternalStore(runner.subscribe, runner.getState)
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!busy) return
    const began = Date.now()
    setSeconds(0)
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - began) / 1000)), 1000)
    return () => clearInterval(id)
  }, [busy])
  const [look, text] = state !== 'ready' ? states[state]
    : progress ? ['busy', progress]
    : waiting ? ['busy', 'Waiting for input']
    : busy ? ['busy', seconds ? `Running, ${seconds < 60 ? `${seconds}s` : formatTime(seconds * 1000)}` : 'Running']
    : states.ready
  return <span className="engine" data-state={look} title={text}><i /><span>{text}</span></span>
}
