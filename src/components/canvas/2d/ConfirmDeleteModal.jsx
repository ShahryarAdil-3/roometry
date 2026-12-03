import useDialogFocus from '@/hooks/useDialogFocus'

export default function ConfirmDeleteModal({ roomId, onCancel, onConfirm }) {
  const dialogRef = useDialogFocus(Boolean(roomId), onCancel)
  if (!roomId) {
    return null
  }

  return (
    <div className="planner-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="confirm-delete-title">
      <div className="planner-modal-card" ref={dialogRef} tabIndex={-1}>
        <h3 id="confirm-delete-title">Delete room?</h3>
        <p>Removing this room will also remove all furniture assigned to it.</p>
        <div className="planner-modal-actions">
          <button type="button" className="secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" onClick={() => onConfirm(roomId)}>
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
