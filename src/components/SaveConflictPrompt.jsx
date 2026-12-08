import useDialogFocus from '@/hooks/useDialogFocus'

export default function SaveConflictPrompt({ conflict, onKeepMine, onUseOtherCopy, onSaveAsCopy }) {
  // A decision is required; Escape closes nothing so no copy is dropped silently.
  const dialogRef = useDialogFocus(Boolean(conflict), () => {})
  if (!conflict) {
    return null
  }

  return (
    <div
      className="planner-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-conflict-title"
    >
      <div className="planner-modal-card" ref={dialogRef} tabIndex={-1}>
        <h3 id="save-conflict-title">This project changed elsewhere</h3>
        <p>
          Another tab or device saved a newer copy named &ldquo;{conflict.name}&rdquo;
          while you were editing. Nothing has been overwritten yet. Choose what to
          keep:
        </p>
        <div className="planner-modal-actions planner-modal-actions-stack">
          <button type="button" onClick={onKeepMine}>
            Keep mine
          </button>
          <button type="button" className="secondary" onClick={onSaveAsCopy}>
            Save as a copy
          </button>
          <button type="button" className="secondary" onClick={onUseOtherCopy}>
            Use the other copy
          </button>
        </div>
      </div>
    </div>
  )
}
