import { Lightbulb } from 'lucide-react'

interface Props {
  /** Parts between backticks are code. */
  text: string
  /** Shows a button that goes to this line. */
  line?: number
  onGoTo?: () => void
}

/** A plain explanation below Python's own error. */
export function Hint({ text, line, onGoTo }: Props) {
  return (
    <div className="hint" role="note">
      <Lightbulb size={16} />
      <p>{text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</p>
      {onGoTo && <button className="btn btn-outline" onClick={onGoTo}>Go to Line {line}</button>}
    </div>
  )
}
