// Scene tab controls for the sidebar.
import { useRef, useState } from 'react'
import ControlSection from '../ControlSection'
import DesignMetricsSection from '../DesignMetricsSection'
import { ControlIcon } from '@components/ui/ControlIcons'
import NumberField from '@components/ui/NumberField'
import { useSceneStore } from '@store/useSceneStore'
import {
  MAX_MODEL_MB,
  SAMPLE_MODEL_ID,
  SAMPLE_MODEL_NAME,
  SAMPLE_MODEL_PATH,
  inspectGlb,
  loadSampleModelBuffer,
  readFileAsDataUrl,
  validateModelFile,
} from '@utils/glbModels'
import { isSupportedTextureUrl } from '@utils/textureUrl'
import { floorTextures, wallTextures } from '@utils/textures'
import { describeSun, formatClock, getSunPosition } from '@utils/sunPosition'

// A preset is "current" only when both its texture URL and its base colour
// match, because several presets share a texture and differ by tint.
const matchPresetName = (presets, material) =>
  Object.entries(presets).find(
    ([, preset]) =>
      preset.textureUrl === material.textureUrl && preset.color === material.color,
  )?.[0] ?? ''

const presetMaterialPatch = (preset) => ({
  color: preset.color,
  roughness: preset.roughness,
  metalness: preset.metalness,
  textureUrl: preset.textureUrl ?? undefined,
})

function SunlightSection() {
  const sunlight = useSceneStore((state) => state.sunlight)
  const setSunlight = useSceneStore((state) => state.setSunlight)
  const sun = getSunPosition(sunlight)
  const latitudeLabel = `${Math.abs(sunlight.latitude).toFixed(1)}° ${sunlight.latitude >= 0 ? 'N' : 'S'}`

  return (
    <ControlSection
      title="Sunlight study"
      icon="sun"
      hint="Place the sun for a real date and latitude. The 3D view swaps the studio light for sun-driven shadows."
    >
      <label className="toggle">
        <input
          type="checkbox"
          checked={sunlight.enabled}
          onChange={(event) =>
            setSunlight({
              enabled: event.target.checked,
              animate: event.target.checked ? sunlight.animate : false,
            })
          }
        />
        Enable sunlight study
      </label>

      {sunlight.enabled && (
        <div className="sun-study-body">
          <label>
            Date
            <input
              type="date"
              value={sunlight.date}
              min="2000-01-01"
              max="2099-12-31"
              onChange={(event) => {
                if (event.target.value) {
                  setSunlight({ date: event.target.value })
                }
              }}
            />
          </label>

          <label>
            Time ({formatClock(sunlight.timeMinutes)})
            <input
              type="range"
              className="sun-time-slider"
              min="0"
              max="1439"
              step="5"
              value={sunlight.timeMinutes}
              onChange={(event) => setSunlight({ timeMinutes: Number(event.target.value) })}
            />
          </label>

          <label>
            Latitude ({latitudeLabel})
            <input
              type="range"
              className="sun-latitude-slider"
              min="-66"
              max="66"
              step="0.5"
              value={Math.min(66, Math.max(-66, sunlight.latitude))}
              onChange={(event) => setSunlight({ latitude: Number(event.target.value) })}
            />
          </label>

          <label className="toggle">
            <input
              type="checkbox"
              checked={sunlight.animate}
              onChange={(event) => setSunlight({ animate: event.target.checked })}
            />
            Animate the sunlight sweep
          </label>

          <p className="sun-readout subtle-note" role="status">
            {describeSun(sun)}
          </p>
        </div>
      )}
    </ControlSection>
  )
}

const TextureUrlInput = ({ value, onCommit, placeholder, className }) => {
  const [draft, setDraft] = useState(value ?? '')
  const [error, setError] = useState('')

  const commit = () => {
    const nextValue = draft.trim()
    if (nextValue && !isSupportedTextureUrl(nextValue)) {
      setError('Use a full http(s) URL, a data URL, or a /path.')
      return
    }

    setError('')
    onCommit(nextValue || undefined)
  }

  return (
    <div className={className}>
      <input
        type="text"
        placeholder={placeholder}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
          if (error) setError('')
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          }
          if (event.key === 'Escape') {
            setDraft(value ?? '')
            setError('')
            event.currentTarget.blur()
          }
        }}
      />
      {error && <span className="subtle-note" role="alert">{error}</span>}
    </div>
  )
}

export default function SceneControlsPanel({
  cameraMode,
  setCameraMode,
  floor,
  ceiling,
  walls,
  setFloorMaterial,
  setCeilingMaterial,
  setWall,
  wallOrder,
  furniturePlacement,
  setFurniturePlacement,
  selectedRoom,
  selectedFurniture,
  selectedFurnitureId,
  setSelectedFurnitureId,
  roomFurniture,
  updateSelectedFurniture,
  handlePlaceFurniture,
  recentFurniture,
  sampleFurnitureTemplates,
  removeFurniture,
  resetScene,
  firstPerson,
  setFirstPersonSettings,
  floorPlan,
}) {
  const floorPresetName = matchPresetName(floorTextures, floor)
  const ceilingPresetName = matchPresetName(wallTextures, ceiling)
  const firstWallPreset = matchPresetName(wallTextures, walls[wallOrder[0]])
  const wallPresetName = wallOrder.every(
    (wallKey) => matchPresetName(wallTextures, walls[wallKey]) === firstWallPreset,
  )
    ? firstWallPreset
    : ''

  const applyFloorPreset = (name) => {
    const preset = floorTextures[name]
    if (preset) setFloorMaterial(presetMaterialPatch(preset))
  }

  const applyCeilingPreset = (name) => {
    const preset = wallTextures[name]
    if (preset) setCeilingMaterial(presetMaterialPatch(preset))
  }

  const applyWallPreset = (name) => {
    const preset = wallTextures[name]
    if (!preset) return
    for (const wallKey of wallOrder) {
      setWall(wallKey, presetMaterialPatch(preset))
    }
  }

  const importedModels = useSceneStore((state) => state.importedModels)
  const addImportedModel = useSceneStore((state) => state.addImportedModel)
  const removeImportedModel = useSceneStore((state) => state.removeImportedModel)
  const modelInputRef = useRef(null)
  const [modelBusy, setModelBusy] = useState(false)
  const [modelMessage, setModelMessage] = useState('')
  const [modelMessageIsError, setModelMessageIsError] = useState(false)

  const reportModel = (message, isError = false) => {
    setModelMessage(message)
    setModelMessageIsError(isError)
  }

  const handleModelFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    const error = validateModelFile(file)
    if (error) {
      reportModel(error, true)
      return
    }

    setModelBusy(true)
    reportModel('Checking model...')
    try {
      const buffer = await file.arrayBuffer()
      const info = await inspectGlb(buffer)
      const url = await readFileAsDataUrl(file)
      const name = file.name.replace(/\.glb$/i, '')
      addImportedModel({ id: `model-${Date.now()}`, name, url, size: file.size })
      reportModel(
        `Added ${name} (${info.meshCount} mesh${info.meshCount === 1 ? '' : 'es'}). Choose Place to use it.`,
      )
    } catch (err) {
      reportModel(err instanceof Error ? err.message : 'This .glb could not be read.', true)
    } finally {
      setModelBusy(false)
    }
  }

  const handleLoadSample = async () => {
    setModelBusy(true)
    reportModel('Loading the bundled sample...')
    try {
      const buffer = await loadSampleModelBuffer()
      await inspectGlb(buffer)
      addImportedModel({
        id: SAMPLE_MODEL_ID,
        name: SAMPLE_MODEL_NAME,
        url: SAMPLE_MODEL_PATH,
        size: buffer.byteLength,
      })
      reportModel('Sample model ready. Choose Place to add it.')
    } catch (err) {
      reportModel(
        err instanceof Error ? err.message : 'The bundled sample could not be loaded.',
        true,
      )
    } finally {
      setModelBusy(false)
    }
  }

  const placeImportedModel = (model) => {
    handlePlaceFurniture({
      type: 'imported',
      label: model.name,
      modelId: model.id,
      scale: [1, 1, 1],
      color: '#9aa7b4',
    })
  }

  return (
    <>
      <ControlSection
        title="Camera & Navigation"
        icon="camera"
        defaultOpen={floorPlan.uiMode === 'visualize'}
      >
        <label>
          Camera
          <select value={cameraMode} onChange={(e) => setCameraMode(e.target.value)}>
            <option value="orbit">Orbit</option>
            <option value="top">Top</option>
            <option value="firstPerson">First Person</option>
          </select>
        </label>

        {cameraMode === 'firstPerson' && (
          <div className="control-group no-margin">
            <p className="subtle-note">WASD/Arrows move, Shift sprint, Space jump, Esc unlock cursor.</p>

            <label>
              Move Speed ({firstPerson.moveSpeed.toFixed(1)})
              <input
                type="range"
                min="1"
                max="8"
                step="0.1"
                value={firstPerson.moveSpeed}
                onChange={(e) => setFirstPersonSettings({ moveSpeed: Number(e.target.value) })}
              />
            </label>

            <label>
              Look Sensitivity ({firstPerson.lookSensitivity.toFixed(1)})
              <input
                type="range"
                min="0.2"
                max="2.5"
                step="0.1"
                value={firstPerson.lookSensitivity}
                onChange={(e) =>
                  setFirstPersonSettings({ lookSensitivity: Number(e.target.value) })
                }
              />
            </label>

            <label>
              Sprint Multiplier ({firstPerson.sprintMultiplier.toFixed(2)})
              <input
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={firstPerson.sprintMultiplier}
                onChange={(e) =>
                  setFirstPersonSettings({ sprintMultiplier: Number(e.target.value) })
                }
              />
            </label>

            <label>
              Jump Strength ({firstPerson.jumpVelocity.toFixed(1)})
              <input
                type="range"
                min="2"
                max="8"
                step="0.1"
                value={firstPerson.jumpVelocity}
                onChange={(e) =>
                  setFirstPersonSettings({ jumpVelocity: Number(e.target.value) })
                }
              />
            </label>

            <label>
              Crouch Height ({firstPerson.crouchHeight.toFixed(1)}m)
              <input
                type="range"
                min="0.8"
                max="1.6"
                step="0.05"
                value={firstPerson.crouchHeight}
                onChange={(e) =>
                  setFirstPersonSettings({ crouchHeight: Number(e.target.value) })
                }
              />
            </label>

            <label>
              Head Bob Intensity ({firstPerson.headBobIntensity.toFixed(2)})
              <input
                type="range"
                min="0"
                max="0.12"
                step="0.01"
                value={firstPerson.headBobIntensity}
                onChange={(e) =>
                  setFirstPersonSettings({ headBobIntensity: Number(e.target.value) })
                }
              />
            </label>
          </div>
        )}
      </ControlSection>

      <SunlightSection />

      <DesignMetricsSection />

      <ControlSection title="Materials" icon="materials" hint="Quickly recolor room surfaces.">
        <label>
          Floor Color
          <input
            type="color"
            value={floor.color}
            onChange={(e) => setFloorMaterial({ color: e.target.value })}
          />
        </label>

        <label>
          Floor Preset
          <select value={floorPresetName} onChange={(e) => applyFloorPreset(e.target.value)}>
            <option value="">Custom / none</option>
            {Object.keys(floorTextures).map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>

        <label>
          Floor Roughness ({floor.roughness.toFixed(2)})
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={floor.roughness}
            onChange={(e) => setFloorMaterial({ roughness: Number(e.target.value) })}
          />
        </label>

        <label>
          Floor Metalness ({floor.metalness.toFixed(2)})
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={floor.metalness}
            onChange={(e) => setFloorMaterial({ metalness: Number(e.target.value) })}
          />
        </label>

        <label>
          Floor Texture URL
          <TextureUrlInput
            key={floor.textureUrl ?? 'empty'}
            placeholder="https://... or /textures/floor.jpg"
            value={floor.textureUrl}
            onCommit={(textureUrl) => setFloorMaterial({ textureUrl })}
          />
        </label>

        <label>
          Ceiling Color
          <input
            type="color"
            value={ceiling.color}
            onChange={(e) => setCeilingMaterial({ color: e.target.value })}
          />
        </label>

        <label>
          Ceiling Roughness ({ceiling.roughness.toFixed(2)})
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={ceiling.roughness}
            onChange={(e) => setCeilingMaterial({ roughness: Number(e.target.value) })}
          />
        </label>

        <label>
          Ceiling Metalness ({ceiling.metalness.toFixed(2)})
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={ceiling.metalness}
            onChange={(e) => setCeilingMaterial({ metalness: Number(e.target.value) })}
          />
        </label>

        <label>
          Ceiling Preset
          <select value={ceilingPresetName} onChange={(e) => applyCeilingPreset(e.target.value)}>
            <option value="">Custom / none</option>
            {Object.keys(wallTextures).map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>

        <div className="control-group no-margin">
          <p className="subtle-note">Walls</p>
          <label>
            Wall Preset (all walls)
            <select value={wallPresetName} onChange={(e) => applyWallPreset(e.target.value)}>
              <option value="">Custom / mixed</option>
              {Object.keys(wallTextures).map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </label>
          {wallOrder.map((wallKey) => (
            <div key={wallKey} className="wall-row">
              <span>{wallKey}</span>
              <input
                type="color"
                value={walls[wallKey].color}
                onChange={(e) => setWall(wallKey, { color: e.target.value })}
              />
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={walls[wallKey].visible}
                  onChange={(e) => setWall(wallKey, { visible: e.target.checked })}
                />
                Show
              </label>
              <TextureUrlInput
                key={walls[wallKey].textureUrl ?? 'empty'}
                className="wall-texture"
                placeholder="Texture URL"
                value={walls[wallKey].textureUrl}
                onCommit={(textureUrl) => setWall(wallKey, { textureUrl })}
              />
              <label>
                Roughness
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={walls[wallKey].roughness}
                  onChange={(e) => setWall(wallKey, { roughness: Number(e.target.value) })}
                />
              </label>
              <label>
                Metalness
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={walls[wallKey].metalness}
                  onChange={(e) => setWall(wallKey, { metalness: Number(e.target.value) })}
                />
              </label>
            </div>
          ))}
        </div>
      </ControlSection>

      <ControlSection title="Furniture" icon="furniture">
        <p className="subtle-note">Choose what to place in the currently selected room.</p>

        <div className="control-group no-margin">
          <p className="subtle-note">Imported 3D models (.glb, max {MAX_MODEL_MB} MB)</p>
          <div className="model-import-row">
            <input
              ref={modelInputRef}
              type="file"
              accept=".glb,model/gltf-binary"
              className="visually-hidden"
              onChange={handleModelFile}
              aria-label="Upload a .glb furniture model"
            />
            <button
              type="button"
              className="room-chip"
              onClick={() => modelInputRef.current?.click()}
              disabled={modelBusy}
            >
              Upload .glb
            </button>
            <button
              type="button"
              className="room-chip"
              onClick={handleLoadSample}
              disabled={modelBusy}
            >
              Load sample
            </button>
          </div>
          {modelMessage && (
            <p
              className={`subtle-note${modelMessageIsError ? ' model-import-error' : ''}`}
              role={modelMessageIsError ? 'alert' : 'status'}
            >
              {modelMessage}
            </p>
          )}
          {importedModels.length > 0 && (
            <ul className="imported-model-list">
              {importedModels.map((model) => (
                <li key={model.id}>
                  <span className="imported-model-name" title={model.name}>
                    {model.name}
                  </span>
                  <span className="imported-model-actions">
                    <button
                      type="button"
                      onClick={() => placeImportedModel(model)}
                      disabled={!selectedRoom}
                    >
                      Place
                    </button>
                    <button
                      type="button"
                      onClick={() => removeImportedModel(model.id)}
                      aria-label={`Remove ${model.name}`}
                    >
                      Remove
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {recentFurniture.length > 0 && (
          <div className="control-group no-margin">
            <p className="subtle-note">Recent</p>
            <div className="room-chip-grid">
              {recentFurniture.map((template) => (
                <button
                  key={`recent-${template.type}`}
                  type="button"
                  className={`room-chip ${furniturePlacement?.type === template.type ? 'active' : ''}`}
                  onClick={() => handlePlaceFurniture(template)}
                  disabled={!selectedRoom}
                >
                  {template.label ?? template.type}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="room-chip-grid">
          {sampleFurnitureTemplates.map((template) => (
            <button
              key={template.type}
              type="button"
              className={`room-chip ${furniturePlacement?.type === template.type ? 'active' : ''}`}
              onClick={() => handlePlaceFurniture(template)}
              disabled={!selectedRoom}
            >
              Place {template.type}
            </button>
          ))}
        </div>

        {furniturePlacement && (
          <div className="control-group no-margin">
            <p className="subtle-note">
              Placement active: click in 3D to drop {furniturePlacement.type}.{' '}
              <button type="button" className="text-link" onClick={() => setFurniturePlacement(null)}>
                Cancel
              </button>
            </p>
            <p className="subtle-note">Tips: Q/E rotate, G toggle snap, Esc cancel placement.</p>

            <label>
              Rotation ({(furniturePlacement.rotationY ?? 0).toFixed(2)} rad)
              <input
                type="range"
                min={-Math.PI}
                max={Math.PI}
                step="0.05"
                value={furniturePlacement.rotationY ?? 0}
                onChange={(e) =>
                  setFurniturePlacement({
                    ...furniturePlacement,
                    rotationY: Number(e.target.value),
                  })
                }
              />
            </label>

            <label className="toggle">
              <input
                type="checkbox"
                checked={furniturePlacement.snapToGrid}
                onChange={(e) =>
                  setFurniturePlacement({
                    ...furniturePlacement,
                    snapToGrid: e.target.checked,
                  })
                }
              />
              <span className="icon-label">
                <ControlIcon name="workspace" size={14} />
                Snap placement to grid
              </span>
            </label>
          </div>
        )}

        <label>
          Selected
          <select
            value={selectedFurnitureId}
            onChange={(e) => setSelectedFurnitureId(e.target.value)}
          >
            <option value="">None</option>
            {roomFurniture.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label ?? item.type} ({item.id.slice(-4)})
              </option>
            ))}
          </select>
        </label>

        {selectedFurniture && (
          <div className="transform-grid">
            <label>
              X
              <NumberField
                step={0.1}
                value={selectedFurniture.position[0]}
                onCommit={(value) =>
                  updateSelectedFurniture('position', [
                    value,
                    selectedFurniture.position[1],
                    selectedFurniture.position[2],
                  ])
                }
              />
            </label>
            <label>
              Y
              <NumberField
                step={0.1}
                value={selectedFurniture.position[1]}
                onCommit={(value) =>
                  updateSelectedFurniture('position', [
                    selectedFurniture.position[0],
                    value,
                    selectedFurniture.position[2],
                  ])
                }
              />
            </label>
            <label>
              Z
              <NumberField
                step={0.1}
                value={selectedFurniture.position[2]}
                onCommit={(value) =>
                  updateSelectedFurniture('position', [
                    selectedFurniture.position[0],
                    selectedFurniture.position[1],
                    value,
                  ])
                }
              />
            </label>
            <label>
              Rot Y
              <NumberField
                step={0.1}
                value={selectedFurniture.rotation[1]}
                onCommit={(value) =>
                  updateSelectedFurniture('rotation', [
                    selectedFurniture.rotation[0],
                    value,
                    selectedFurniture.rotation[2],
                  ])
                }
              />
            </label>
            <label>
              Scale
              <NumberField
                min={0.1}
                step={0.1}
                value={selectedFurniture.scale[0]}
                onCommit={(value) => {
                  updateSelectedFurniture('scale', [value, value, value])
                }}
              />
            </label>
          </div>
        )}

        <ul className="furniture-list compact-list">
          {roomFurniture.map((item) => (
            <li key={item.id}>
              <span>{item.label ?? item.type}</span>
              <button type="button" onClick={() => removeFurniture(item.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      </ControlSection>

      <button type="button" className="danger" onClick={resetScene}>
        <span className="icon-label">
          <ControlIcon name="reset" size={14} />
          Reset Scene
        </span>
      </button>
    </>
  )
}
