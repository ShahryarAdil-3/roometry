import useDialogFocus from '@/hooks/useDialogFocus'
import { AnimatePresence } from 'framer-motion'
import * as motion from 'framer-motion/m'
import { BookOpen, Keyboard, X } from 'lucide-react'

const IS_MAC =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform ?? '')
const MOD = IS_MAC ? '⌘' : 'Ctrl'

const BASICS = [
  {
    title: 'Draw a room',
    body: 'On the 2D plan, drag on the empty grid to draw a rectangle. Drag its edges to resize it, or type exact sizes in the Rooms panel.',
  },
  {
    title: 'Add doors and windows',
    body: 'Select a room, open More tools at the bottom of the side panel, then choose Doors or Windows, pick a wall, and press Add.',
  },
  {
    title: 'Place furniture',
    body: 'Open the Furniture tab, choose an item, then click inside the room to place it. While placing, use Q and E to rotate.',
  },
  {
    title: 'Look around in 3D',
    body: 'Press the 3D button in the top-right corner, or Visualize in the side panel, to walk through the room. Press 2D to return to the plan.',
  },
  {
    title: 'Save your work',
    body: 'Roometry saves automatically once your project exists. Use Save in the header any time. Export the 2D plan as SVG or PNG from the Floor Planner header.',
  },
  {
    title: 'Start from a photo',
    body: 'On the dashboard, choose Import Floor Plan to turn an image into rooms. Check the result, then fine-tune it by hand.',
  },
]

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

const TABS = [
  { id: 'basics', label: 'Basics' },
  { id: 'shortcuts', label: 'Keyboard shortcuts' },
]

export default function HelpModal({ open, tab = 'basics', onTabChange, onClose }) {
  const dialogRef = useDialogFocus(open, onClose)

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
            className="help-modal-card"
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-modal-title"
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
                <BookOpen size={18} aria-hidden="true" />
                <h2 id="help-modal-title">Help</h2>
              </div>
              <button
                type="button"
                className="shortcut-modal-close"
                onClick={onClose}
                aria-label="Close help"
              >
                <X size={16} />
              </button>
            </header>

            <div className="help-modal-tabs" role="tablist" aria-label="Help topics">
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`help-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls={`help-panel-${id}`}
                  className={tab === id ? 'active' : ''}
                  onClick={() => onTabChange?.(id)}
                >
                  {id === 'basics' ? (
                    <BookOpen size={14} aria-hidden="true" />
                  ) : (
                    <Keyboard size={14} aria-hidden="true" />
                  )}
                  {label}
                </button>
              ))}
            </div>

            {tab === 'basics' ? (
              <div
                className="shortcut-modal-body help-basics"
                role="tabpanel"
                id="help-panel-basics"
                aria-labelledby="help-tab-basics"
              >
                <p className="help-basics-intro">
                  Six short steps cover everything you need. You can reopen this guide any time
                  with the Help button or the <kbd>?</kbd> key.
                </p>
                <ol className="help-basics-list">
                  {BASICS.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}.</strong> {item.body}
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div
                className="shortcut-modal-body"
                role="tabpanel"
                id="help-panel-shortcuts"
                aria-labelledby="help-tab-shortcuts"
              >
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
            )}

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
