import { useEffect, useRef } from 'react'

const focusableSelector = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

export default function useDialogFocus(open, onClose) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return undefined
    const previousFocus = document.activeElement
    const inertElements = []
    let current = dialog
    while (current.parentElement && current !== document.body) {
      for (const sibling of current.parentElement.children) {
        if (sibling !== current && !sibling.inert) {
          sibling.inert = true
          inertElements.push(sibling)
        }
      }
      current = current.parentElement
    }
    const focusable = () => [...dialog.querySelectorAll(focusableSelector)]
      .filter((element) => element.getClientRects().length && !element.closest('[inert]'))
    const firstField = dialog.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled])')
    ;(firstField ?? focusable()[0] ?? dialog).focus()

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        closeRef.current?.()
      } else if (event.key === 'Tab') {
        const items = focusable()
        const first = items[0] ?? dialog
        const last = items.at(-1) ?? dialog
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      inertElements.forEach((element) => { element.inert = false })
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [open])

  return ref
}
