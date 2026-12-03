import useDialogFocus from '@/hooks/useDialogFocus'

export default function PlanExportModal({
  plan,
  busy,
  error,
  onClose,
  onDownloadSvg,
  onDownloadPng,
}) {
  const dialogRef = useDialogFocus(Boolean(plan), () => { if (!busy) onClose() })
  if (!plan) {
    return null
  }

  return (
    <div
      className="planner-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-export-title"
    >
      <div className="planner-modal-card plan-export-card" ref={dialogRef} tabIndex={-1}>
        <h3 id="plan-export-title">Export 2D plan</h3>
        <p>
          {plan.roomCount} room{plan.roomCount === 1 ? '' : 's'} · {plan.area.toFixed(1)} m² ·
          title block, scale bar and north arrow included.
        </p>
        <div
          className="plan-export-preview"
          aria-label="Plan export preview"
          dangerouslySetInnerHTML={{ __html: plan.svg }}
        />
        <p className="plan-export-note">
          SVG stays sharp at any size. PNG is rasterized up to 2400 px on the long edge.
        </p>
        {error ? (
          <p className="plan-export-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="planner-modal-actions">
          <button type="button" className="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="secondary" onClick={onDownloadSvg} disabled={busy}>
            Download SVG
          </button>
          <button type="button" onClick={onDownloadPng} disabled={busy}>
            {busy ? 'Rendering PNG…' : 'Download PNG'}
          </button>
        </div>
      </div>
    </div>
  )
}