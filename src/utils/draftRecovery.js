// A best-effort copy of unsaved edits kept in IndexedDB. When the browser or
// tab closes before autosave runs, the next visit can offer to restore it.
// Every call resolves quietly: recovery must never break editing.
const DB_NAME = 'roometry-recovery'
const STORE_NAME = 'drafts'
const DRAFT_KEY = 'current'

let databasePromise = null

function openDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (!databasePromise) {
    databasePromise = new Promise((resolve) => {
      let request
      try {
        request = indexedDB.open(DB_NAME, 1)
      } catch {
        resolve(null)
        return
      }
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE_NAME)) {
          request.result.createObjectStore(STORE_NAME)
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    })
  }
  return databasePromise
}

async function withStore(mode, action) {
  const db = await openDatabase()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE_NAME, mode)
      const request = action(transaction.objectStore(STORE_NAME))
      let result = null
      if (request) request.onsuccess = () => { result = request.result ?? null }
      transaction.oncomplete = () => resolve(result)
      transaction.onerror = () => resolve(null)
      transaction.onabort = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export function saveDraft(draft) {
  return withStore('readwrite', (store) => store.put(draft, DRAFT_KEY))
}

export function readDraft() {
  return withStore('readonly', (store) => store.get(DRAFT_KEY))
}

export function clearDraft() {
  return withStore('readwrite', (store) => store.delete(DRAFT_KEY))
}
