/** Shown beside a file's name until its last edits are saved, as in VS Code. */
export function UnsavedDot({ on }: { on: boolean }) {
  return <span className="unsaved" data-on={on || undefined} />
}
