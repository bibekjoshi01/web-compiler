import { CloudAlert } from 'lucide-react'
import { useSaveFailed } from '@/storage/useStored'

/** Saving is automatic and silent. This only appears when it is not working. */
export function SaveWarning() {
  if (!useSaveFailed()) return null
  return <span className="save-warning" role="alert" title="Browser storage is full or blocked. Download the file to keep it."><CloudAlert size={14} />Not saved</span>
}
