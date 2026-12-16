// Persist and manage recent furniture templates.
import { useEffect, useState } from 'react'

const RECENT_FURNITURE_KEY = 'roometry-recent-furniture'

const loadStoredFurniture = () => {
  if (typeof window === 'undefined') {
    return []
  }

  try {
    const stored = JSON.parse(window.localStorage.getItem(RECENT_FURNITURE_KEY) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

export default function useRecentFurniture() {
  const [recentFurniture, setRecentFurniture] = useState(loadStoredFurniture)

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(RECENT_FURNITURE_KEY, JSON.stringify(recentFurniture))
  }, [recentFurniture])

  const addRecentFurniture = (template) => {
    setRecentFurniture((current) => {
      const identity = template.catalogId != null
        ? `catalog:${template.catalogId}`
        : template.modelId != null
          ? `model:${template.modelId}`
          : `type:${template.type}`
      const same = (item) => (item.catalogId != null
        ? `catalog:${item.catalogId}`
        : item.modelId != null
          ? `model:${item.modelId}`
          : `type:${item.type}`) === identity
      const next = [template, ...current.filter((item) => !same(item))]
      return next.slice(0, 8)
    })
  }

  return { recentFurniture, addRecentFurniture, setRecentFurniture }
}
