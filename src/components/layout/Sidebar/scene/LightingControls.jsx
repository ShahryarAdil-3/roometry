// Lighting-mode controls: global exposure/tone mapping, daylight and per-fixture switches.
import { useState } from 'react'
import ControlSection from '../ControlSection'
import { useSceneStore } from '@store/useSceneStore'
import { useAssetCatalog } from '@hooks/useAssetCatalog'
import {
  MAX_FIXTURE_INTENSITY,
  MAX_FIXTURE_LIGHTS,
  MAX_FIXTURE_TEMPERATURE,
  MAX_SHADOW_FIXTURES,
  MIN_FIXTURE_TEMPERATURE,
  TONE_MAPPINGS,
  getCatalogDefinition,
  sanitizeFixtureLight,
} from '@utils/lighting'
import { formatClock } from '@utils/sunPosition'

const FIXTURE_TYPES = new Set([
  'floorLamp', 'tableLamp', 'ceilingLamp', 'wallLamp',
  'pendantLight', 'tableLight', 'wallSconce',
])

const TYPE_DEFAULTS = {
  floorLamp: { enabled: false, intensity: 65, temperature: 2800 },
  tableLamp: { enabled: false, intensity: 45, temperature: 3000 },
  ceilingLamp: { enabled: false, intensity: 80, temperature: 2700 },
  pendantLight: { enabled: false, intensity: 80, temperature: 2700 },
  wallLamp: { enabled: false, intensity: 35, temperature: 2700 },
  wallSconce: { enabled: false, intensity: 35, temperature: 2700 },
}

const TONE_LABELS = { aces: 'ACES Filmic', agx: 'AgX', neutral: 'Neutral' }
const TIME_PRESETS = [
  { label: 'Morning', minutes: 7 * 60 },
  { label: 'Golden hour', minutes: 18 * 60 },
  { label: 'Night', minutes: 22 * 60 },
]

function FixtureRows({ roomFurniture, catalog, updateFurniture }) {
  const fixtures = roomFurniture.filter((item) => {
    if (item.light) return true
    if (FIXTURE_TYPES.has(item.type)) return true
    return Boolean(getCatalogDefinition(item, catalog)?.light)
  })

  if (fixtures.length === 0) {
    return <p className="subtle-note">Place a lamp, pendant or sconce from the Furniture section to control it here.</p>
  }

  return (
    <div className="lighting-fixtures">
      {fixtures.map((item) => {
        const definition = getCatalogDefinition(item, catalog)
        const defaults = definition?.light ?? TYPE_DEFAULTS[item.type] ?? { enabled: false, intensity: 40, temperature: 2700 }
        const light = sanitizeFixtureLight(item.light, defaults)
        const label = item.label ?? definition?.name ?? item.type
        const update = (patch) => updateFurniture(item.id, {
          light: sanitizeFixtureLight({ ...light, ...patch }, defaults),
        })
        return (
          <div key={item.id} className="lighting-fixture-row">
            <label className="toggle">
              <input
                type="checkbox"
                checked={light.enabled}
                aria-label={`${label} on`}
                onChange={(event) => update({ enabled: event.target.checked })}
              />
              {label}
            </label>
            <label>
              <span className="subtle-note">Intensity ({light.intensity})</span>
              <input
                type="number"
                min={0}
                max={MAX_FIXTURE_INTENSITY}
                step={1}
                value={light.intensity}
                aria-label={`${label} intensity`}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) update({ intensity: value })
                }}
              />
            </label>
            <label>
              <span className="subtle-note">Temperature ({light.temperature}K)</span>
              <input
                type="number"
                min={MIN_FIXTURE_TEMPERATURE}
                max={MAX_FIXTURE_TEMPERATURE}
                step={50}
                value={light.temperature}
                aria-label={`${label} temperature`}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) update({ temperature: value })
                }}
              />
            </label>
          </div>
        )
      })}
    </div>
  )
}

export default function LightingSection({ defaultOpen = false, roomFurniture, updateFurniture }) {
  const lighting = useSceneStore((state) => state.lighting)
  const setLighting = useSceneStore((state) => state.setLighting)
  const sunlight = useSceneStore((state) => state.sunlight)
  const setSunlight = useSceneStore((state) => state.setSunlight)
  // The catalog is shared with the furniture section once that section has
  // loaded it; until then fixtures fall back to their type defaults so mounting
  // the sidebar never fetches anything on its own.
  const catalogEnabled = lighting.enabled && typeof window !== 'undefined'
  const { items: catalog } = useAssetCatalog('furniture', catalogEnabled)
  const [openAdvanced, setOpenAdvanced] = useState(false)

  return (
    <ControlSection
      title="Lighting mode"
      icon="sun"
      defaultOpen={defaultOpen}
      hint="Switch off studio lighting and light the room with placed fixtures and daylight through its windows."
    >
      <label className="toggle">
        <input
          type="checkbox"
          checked={lighting.enabled}
          onChange={(event) => setLighting({ enabled: event.target.checked })}
        />
        Enable lighting mode
      </label>

      {lighting.enabled && (
        <div className="lighting-controls">
          <div className="lighting-grid">
            <label>
              Exposure
              <input
                type="number"
                min={0}
                max={3}
                step={0.1}
                value={lighting.exposure}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) setLighting({ exposure: value })
                }}
              />
            </label>
            <div className="labeled-control">
              <label htmlFor="lighting-tone-mapping">Tone mapping</label>
              <select
                id="lighting-tone-mapping"
                value={lighting.toneMapping}
                onChange={(event) => setLighting({ toneMapping: event.target.value })}
              >
                {TONE_MAPPINGS.map((mapping) => (
                  <option key={mapping} value={mapping}>{TONE_LABELS[mapping] ?? mapping}</option>
                ))}
              </select>
            </div>
            <label>
              Daylight intensity
              <input
                type="number"
                min={0}
                max={8}
                step={0.1}
                value={lighting.daylightIntensity}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  if (Number.isFinite(value)) setLighting({ daylightIntensity: value })
                }}
              />
            </label>
            <label>
              Daylight color
              <input
                type="color"
                value={lighting.daylightColor}
                onChange={(event) => setLighting({ daylightColor: event.target.value })}
              />
            </label>
          </div>

          <div className="lighting-time">
            <p className="subtle-note">Time of day ({formatClock(sunlight.timeMinutes)})</p>
            <input
              type="range"
              min={0}
              max={1439}
              step={5}
              value={sunlight.timeMinutes}
              aria-label="Lighting time of day"
              onChange={(event) => setSunlight({ timeMinutes: Number(event.target.value) })}
            />
            <div className="room-chip-grid lighting-presets">
              {TIME_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className="room-chip"
                  onClick={() => setSunlight({ timeMinutes: preset.minutes })}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="text-link"
            aria-expanded={openAdvanced}
            onClick={() => setOpenAdvanced((value) => !value)}
          >
            {openAdvanced ? 'Hide Sunlight study controls' : 'Open Sunlight study controls'}
          </button>
          {openAdvanced && (
            <p className="subtle-note">
              Sunlight study sets the date, latitude and sun animation used by lighting mode.
            </p>
          )}

          <p className="subtle-note lighting-cap-note">
            Budget: {MAX_SHADOW_FIXTURES} shadowed fixtures and {MAX_FIXTURE_LIGHTS} direct lights.
            Extra fixtures still glow but do not add shadow maps.
          </p>

          <FixtureRows
            roomFurniture={roomFurniture}
            catalog={catalog}
            updateFurniture={updateFurniture}
          />
        </div>
      )}
    </ControlSection>
  )
}
