import { BookOpen, X } from 'lucide-react'

export const ONBOARDING_STORAGE_KEY = 'roometry_onboarding_seen'

export default function EditorOnboarding({ onDismiss, onShowHelp }) {
  return (
    <section className="editor-onboarding" aria-labelledby="editor-onboarding-title">
      <div className="editor-onboarding-head">
        <h3 id="editor-onboarding-title">New to Roometry?</h3>
        <button
          type="button"
          className="editor-onboarding-close"
          onClick={onDismiss}
          aria-label="Dismiss getting started"
        >
          <X size={14} />
        </button>
      </div>
      <ol>
        <li>
          <strong>Draw a room.</strong> Drag on the empty grid to draw a rectangle.
        </li>
        <li>
          <strong>Place furniture.</strong> Open the Furniture tab, pick an item, then click in the
          room.
        </li>
        <li>
          <strong>Look around in 3D.</strong> Press the 3D button in the top-right corner.
        </li>
      </ol>
      <div className="editor-onboarding-actions">
        <button type="button" className="editor-onboarding-help" onClick={onShowHelp}>
          <BookOpen size={14} aria-hidden="true" />
          Show me how
        </button>
        <button type="button" onClick={onDismiss}>
          Got it
        </button>
      </div>
    </section>
  )
}
