// Sidebar section: live floor area, wall length and a simple cost estimate.
// Rates and currency are display preferences, so editing them never touches
// undo history; the numbers themselves are recomputed from room outlines.
import { useState } from 'react'
import { getRoomPolygon, useSceneStore } from '@store/useSceneStore'
import NumberField from '@components/ui/NumberField'
import {
  formatMeasure,
  formatMoney,
  getRoomMetrics,
  sumRoomMetrics,
} from '@utils/designMetrics'
import ControlSection from './ControlSection'

function CurrencyField({ value, onCommit }) {
  const [draft, setDraft] = useState(value)
  const [editing, setEditing] = useState(false)

  if (!editing && draft !== value) {
    setDraft(value)
  }

  return (
    <input
      type="text"
      maxLength={4}
      value={editing ? draft : value}
      onFocus={() => {
        setEditing(true)
        setDraft(value)
      }}
      onChange={(event) => {
        const raw = event.target.value
        setDraft(raw)
        if (raw.trim()) onCommit(raw)
      }}
      onBlur={() => {
        setEditing(false)
        if (!draft.trim()) setDraft(value)
      }}
    />
  )
}

export default function DesignMetricsSection() {
  const rooms = useSceneStore((state) => state.floorPlan.rooms)
  const metrics = useSceneStore((state) => state.designMetrics)
  const setDesignMetrics = useSceneStore((state) => state.setDesignMetrics)

  const rows = rooms.map((room) => ({
    id: room.id,
    name: room.name,
    ...getRoomMetrics(getRoomPolygon(room), metrics),
  }))
  const total = sumRoomMetrics(rows)

  return (
    <ControlSection
      title="Design metrics"
      icon="metrics"
      hint="Area, wall length and a study cost estimate, updated as you edit the plan."
    >
      <div className="metrics-rate-grid">
        <label>
          Floor rate ({metrics.currency}/m²)
          <NumberField
            min={0}
            step={5}
            value={metrics.floorRate}
            onCommit={(floorRate) => setDesignMetrics({ floorRate })}
          />
        </label>
        <label>
          Wall rate ({metrics.currency}/m)
          <NumberField
            min={0}
            step={5}
            value={metrics.wallRate}
            onCommit={(wallRate) => setDesignMetrics({ wallRate })}
          />
        </label>
      </div>

      <label>
        Currency
        <CurrencyField
          value={metrics.currency}
          onCommit={(currency) => setDesignMetrics({ currency })}
        />
      </label>

      {rows.length === 0 ? (
        <p className="subtle-note">Add a room to see area and cost estimates.</p>
      ) : (
        <>
          <table className="metrics-table">
            <caption className="visually-hidden">Floor area and cost estimate per room</caption>
            <thead>
              <tr>
                <th scope="col">Room</th>
                <th scope="col">Area</th>
                <th scope="col">Walls</th>
                <th scope="col">Estimate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.name}</th>
                  <td>{formatMeasure(row.area)} m²</td>
                  <td>{formatMeasure(row.wallLength)} m</td>
                  <td>{formatMoney(row.cost, metrics.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="metrics-total" role="status">
            <span>
              Total — {formatMeasure(total.area)} m², {formatMeasure(total.wallLength)} m of wall
            </span>
            <strong>{formatMoney(total.cost, metrics.currency)}</strong>
          </div>
        </>
      )}
    </ControlSection>
  )
}
