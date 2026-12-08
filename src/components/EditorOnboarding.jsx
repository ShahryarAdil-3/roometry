import { BookOpen, X } from 'lucide-react'

export const ONBOARDING_STORAGE_KEY = 'roometry_onboarding_seen'

export default function EditorOnboarding({ onDismiss, onShowHelp }) {
  return (
    <section className="editor-onboarding" aria-labelledby="editor-onboarding-title">
      <div className="editor-onboarding-head">
        <h2 id="editor-onboarding-title">New to Roometry?</h2>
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
          <strong>Draw a room.</strong> Drag on the empty grid, or select a room to adjust its dimensions.
        </li>
        <li>
          <strong>Place furniture.</strong> In Visual Tools, open Furniture. Pick an item, then click in your room.
        </li>
        <li>
          <strong>Look around in 3D.</strong> Choose 3D view above the canvas. Return to 2D plan to keep drawing.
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
