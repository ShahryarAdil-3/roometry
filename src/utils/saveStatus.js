// Plain-language "when did this save" label for the editor save badge.
// Kept dependency-free so it can be unit-tested in isolation.
export function formatSavedAgo(savedAt, now = Date.now()) {
  if (!savedAt) return 'Saved'

  const seconds = Math.max(0, Math.floor((now - savedAt) / 1000))
  if (seconds < 60) return 'Saved just now'

  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `Saved ${minutes} min ago`

  const time = new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return `Saved at ${time}`
}
