import { useCallback, useEffect, useState } from 'react'

const CATALOG_PATHS = {
  materials: '/materials/catalog.json',
  furniture: '/furniture/catalog.json',
}

const cache = new Map()

const loadCatalog = (kind) => {
  const path = CATALOG_PATHS[kind]
  if (!path) return Promise.reject(new Error('Unknown asset catalog.'))
  if (!cache.has(kind)) {
    const request = fetch(path, { headers: { Accept: 'application/json' } })
      .then((response) => {
        if (!response.ok) throw new Error(`Asset catalog request failed (${response.status}).`)
        return response.json()
      })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Asset catalog is not a list.')
        const items = data.filter((entry) => entry && typeof entry === 'object' && typeof entry.id === 'string')
        cache.set(kind, Promise.resolve(items))
        return items
      })
      .catch((error) => {
        cache.delete(kind)
        throw error
      })
    cache.set(kind, request)
  }
  return cache.get(kind)
}

// Fetches only the small same-origin catalog JSON. Full textures/models are
// requested by their renderers when an item is actually used.
export const useAssetCatalog = (kind, enabled = true) => {
  const [result, setResult] = useState({ key: null, items: [], error: null })
  const [attempt, setAttempt] = useState(0)
  const requestKey = enabled ? `${kind}:${attempt}` : null

  useEffect(() => {
    if (!enabled || requestKey === null) return undefined
    let active = true
    loadCatalog(kind)
      .then((items) => {
        if (active) setResult({ key: requestKey, items, error: null })
      })
      .catch((reason) => {
        if (active) setResult({
          key: requestKey,
          items: [],
          error: reason instanceof Error ? reason.message : 'Asset catalog could not be loaded.',
        })
      })
    return () => { active = false }
  }, [kind, enabled, requestKey])

  const retry = useCallback(() => {
    cache.delete(kind)
    setAttempt((value) => value + 1)
  }, [kind])

  const current = enabled && result.key === requestKey
  return {
    items: current ? result.items : [],
    loading: enabled && !current,
    error: current ? result.error : null,
    retry,
  }
}
