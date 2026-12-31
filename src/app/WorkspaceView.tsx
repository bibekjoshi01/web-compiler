import { Component, lazy, Suspense, useState, type ReactNode } from 'react'
import type { Workspace } from './workspaces'

/** Shown if a screen cannot be downloaded, for example because the connection dropped. */
class LoadError extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="view-message" role="alert">
        <p>This screen could not be loaded. Check your connection and try again.</p>
        <button className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}

export function WorkspaceView({ workspace }: { workspace: Workspace }) {
  const [View] = useState(() => lazy(async () => {
    const { View, prepare } = await workspace.load()
    prepare?.()
    return { default: View }
  }))
  return <LoadError><Suspense fallback={null}><View /></Suspense></LoadError>
}
