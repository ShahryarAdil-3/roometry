// Numeric input that keeps a text draft while focused, so intermediate states
// like "-", "0." or an empty field are typeable before the number is committed.
import { useState } from 'react'

export default function NumberField({ value, onCommit, step = 0.1, onKeyDown, ...props }) {
  const [draft, setDraft] = useState(() => String(value))
  const [editing, setEditing] = useState(false)

  // Mirror external updates (undo, room switch, clamping) whenever the user
  // is not actively typing.
  if (!editing && draft !== String(value)) {
    setDraft(String(value))
  }

  const commit = (raw) => {
    const parsed = Number(raw)
    if (raw.trim() !== '' && Number.isFinite(parsed)) {
      onCommit(parsed)
      return true
    }
    return false
  }

  return (
    <input
      {...props}
      type="number"
      step={step}
      value={editing ? draft : String(value)}
      onFocus={() => {
        setEditing(true)
        setDraft(String(value))
      }}
      onChange={(event) => {
        const raw = event.target.value
        setDraft(raw)
        commit(raw)
      }}
      onBlur={() => {
        setEditing(false)
        if (!commit(draft)) {
          setDraft(String(value))
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        }
        onKeyDown?.(event)
      }}
    />
  )
}
