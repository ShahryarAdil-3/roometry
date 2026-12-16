// Searchable, category-filtered thumbnail picker shared by materials and furniture.
import { useMemo, useState } from 'react'

export default function AssetPicker({
  items,
  loading,
  error,
  onRetry,
  noun,
  searchLabel,
  categoryLabel,
  onChoose,
  actionLabel,
  loadingLabel,
  emptyLabel,
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')

  const categories = useMemo(
    () => [...new Set(items.map((entry) => entry.category).filter(Boolean))].sort(),
    [items],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return items.filter((entry) => {
      if (category && entry.category !== category) return false
      if (!needle) return true
      return [entry.name, entry.id, entry.category, entry.type]
        .filter((value) => typeof value === 'string')
        .some((value) => value.toLowerCase().includes(needle))
    })
  }, [items, query, category])

  const resetFilters = () => {
    setQuery('')
    setCategory('')
  }

  if (error) {
    return (
      <div className="asset-picker" role="group" aria-label={`${noun} library`}>
        <p className="subtle-note model-import-error" role="alert">
          The {noun} catalog could not be loaded. {error}
        </p>
        {onRetry && (
          <button type="button" className="room-chip" onClick={onRetry}>
            Retry {noun} catalog
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="asset-picker" role="group" aria-label={`${noun} library`}>
      <div className="asset-picker-field">
        <span className="subtle-note">{searchLabel}</span>
        <input
          type="search"
          value={query}
          placeholder={`Search ${noun}...`}
          aria-label={searchLabel}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="asset-picker-field">
        <span className="subtle-note">{categoryLabel}</span>
        <select
          value={category}
          aria-label={categoryLabel}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </div>

      {loading && <p className="subtle-note">{loadingLabel ?? `Loading ${noun} catalog...`}</p>}
      {!loading && !error && filtered.length === 0 && (
        <div className="asset-picker-empty">
          <p className="subtle-note" role="status">
            {emptyLabel ?? `No matching ${noun}`} for the current search or category.
          </p>
          <button type="button" className="room-chip" onClick={resetFilters}>
            Reset filters
          </button>
        </div>
      )}
      {!loading && filtered.length > 0 && (
        <div className="asset-picker-grid">
          {filtered.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="asset-picker-item"
              aria-label={`${actionLabel} ${entry.name}`}
              title={entry.name}
              onClick={() => onChoose(entry)}
            >
              <img
                src={entry.thumbnail}
                alt=""
                width="160"
                height="120"
                loading="lazy"
                decoding="async"
              />
              <span className="asset-picker-name">{entry.name}</span>
              {entry.category && <span className="asset-picker-meta">{entry.category}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
