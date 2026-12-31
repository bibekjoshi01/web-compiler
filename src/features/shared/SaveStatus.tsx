import { Check, CloudAlert } from 'lucide-react'
import { useSaveState } from '@/storage/useStored'

export function SaveStatus() {
  const state = useSaveState()
  if (state === 'failed')
    return <span className="save-state failed" title="Browser storage is full or blocked. Download the file to keep it."><CloudAlert size={14} />Not saved</span>
  return <span className="save-state" title="Saved in this browser only">{state === 'saving' ? 'Saving…' : <><Check size={14} />Saved</>}</span>
}
