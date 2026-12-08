import useDialogFocus from '@/hooks/useDialogFocus'

export default function RecoveryPrompt({ draft, onDiscard, onRestore }) {
  const dialogRef = useDialogFocus(Boolean(draft), onDiscard)
  if (!draft) {
    return null
  }

  return (
    <div
      className="planner-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recovery-prompt-title"
    >
      <div className="planner-modal-card" ref={dialogRef} tabIndex={-1}>
        <h3 id="recovery-prompt-title">Restore unsaved work?</h3>
        <p>
          This project was closed before its last changes were saved. Restore
          brings those changes back; discarding keeps the last saved version.
        </p>
        <div className="planner-modal-actions">
          <button type="button" className="secondary" onClick={onDiscard}>
            Discard
          </button>
          <button type="button" onClick={onRestore}>
            Restore my work
          </button>
        </div>
      </div>
    </div>
  )
}
