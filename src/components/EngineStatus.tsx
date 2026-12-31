import { runner } from '../engine'

export function EngineStatus({ busy, waiting }: { busy: boolean; waiting?: boolean }) {
  const [state, text] = !runner.available ? ['off', 'Python not connected'] : waiting ? ['busy', 'Waiting for input'] : busy ? ['busy', 'Running'] : ['ready', 'Python ready']
  return <span className="engine" data-state={state} title={text}><i /><span>{text}</span></span>
}
