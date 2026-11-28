import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Keyboard, X } from 'lucide-react'

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform ?? '')
const MOD = IS_MAC ? '⌘' : 'Ctrl'

const SHORTCUT_GROUPS = [
  {
    title: 'General',
    items: [
      { keys: [MOD, 'S'], label: 'Save project' },
      { keys: [MOD, 'Z'], label: 'Undo' },
      { keys: [MOD, 'Shift', 'Z'], label: 'Redo' },
      { keys: [MOD, 'Y'], label: 'Redo (alternative)' },
      { keys: ['?'], label: 'Show this reference' },
      { keys: ['Esc'], label: 'Close dialog or cancel placement' },
    ],
  },
  {
    title: '2D Plan',
    items: [
      { keys: ['Drag room'], label: 'Move selected room' },
      { keys: ['Drag handle'], label: 'Resize selected room' },
      { keys: ['Arrow keys'], label: 'Nudge selected room 1 m' },
      { keys: ['Shift', 'Arrows'], label: 'Nudge selected room 5 m' },
      { keys: ['Delete'], label: 'Delete selected room' },
    ],
  },
  {
    title: '3D View',
    items: [
      { keys: ['Drag'], label: 'Orbit camera' },
      { keys: ['Scroll'], label: 'Zoom' },
      { keys: ['Click canvas'], label: 'Capture the mouse in first-person view' },
      { keys: ['W', 'A', 'S', 'D'], label: 'Walk' },
      { keys: ['Shift'], label: 'Sprint' },
      { keys: ['Space'], label: 'Jump' },
      { keys: ['F'], label: 'Pick up nearby furniture' },
      { keys: ['Q', 'E'], label: 'Rotate furniture while placing' },
      { keys: ['G'], label: 'Toggle placement snapping' },
    ],
  },
]

export default function ShortcutHelpModal({ open, onClose }) {
  const closeRef = useRef(null)
  const previousFocusRef = useRef(null)

  useEffect(() => {
    if (!open) {
      return undefined
    }

    previousFocusRef.current = document.activeElement
    closeRef.current?.focus()

    return () => {
      const previous = previousFocusRef.current
      if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus()
      }
    }
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="shortcut-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
        >
          <motion.div
            className="shortcut-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcut-modal-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.stopPropagation()
                onClose()
              }
            }}
          >
            <header className="shortcut-modal-header">
              <div className="shortcut-modal-title">
                <Keyboard size={18} aria-hidden="true" />
                <h2 id="shortcut-modal-title">Keyboard shortcuts</h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="shortcut-modal-close"
                onClick={onClose}
                aria-label="Close keyboard shortcuts"
              >
                <X size={16} />
              </button>
            </header>

            <div className="shortcut-modal-body">
              {SHORTCUT_GROUPS.map((group) => (
                <section key={group.title} className="shortcut-modal-group">
                  <h3 className="shortcut-modal-group-title">{group.title}</h3>
                  <dl className="shortcut-modal-list">
                    {group.items.map((item) => (
                      <div className="shortcut-modal-row" key={`${group.title}-${item.label}`}>
                        <dt className="shortcut-modal-label">{item.label}</dt>
                        <dd className="shortcut-modal-keys">
                          {item.keys.map((key, index) => (
                            <span className="shortcut-modal-key" key={`${key}-${index}`}>
                              <kbd>{key}</kbd>
                              {index < item.keys.length - 1 && (
                                <span className="shortcut-modal-plus" aria-hidden="true">
                                  +
                                </span>
                              )}
                            </span>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>

            <footer className="shortcut-modal-footer">
              <span>Shortcuts are ignored while typing in a field.</span>
              <button type="button" className="shortcut-modal-done" onClick={onClose}>
                Done
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}