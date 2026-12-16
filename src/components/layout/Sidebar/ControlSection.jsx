// Collapsible controls section.
import { useState } from 'react'
import { ControlIcon } from '@components/ui/ControlIcons'

export default function ControlSection({ title, icon, defaultOpen = false, hint, lazy = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <details
      className="control-section"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="icon-label">
          <span className="icon-badge">
            <ControlIcon name={icon} size={14} />
          </span>
          <span>{title}</span>
        </span>
      </summary>
      <div className="control-section-body">
        {hint ? <p className="control-hint">{hint}</p> : null}
        {(!lazy || open) ? children : null}
      </div>
    </details>
  )
}
