/**
 * FloorPlanImportModal (v2)
 *
 * Step 1 – Upload a floor-plan image.
 * Step 2 – Calibrate the scale (overall width, or measure two points), tune
 *          detection, and correct detected rooms directly on the preview
 *          (drag to move, corner handle to resize, merge or delete).
 * Step 3 – Review/edit room names and sizes, then create the project.
 *
 * On confirm it calls
 *   onImport({ name, rooms, planBoundsM, imageWidthM, imageDepthM,
 *              pixelsPerMetre, furnitureCount })
 * where `rooms` are metre rectangles in image coordinates. The caller centres
 * them on `planBoundsM`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import * as motion from 'framer-motion/m'
import {
  Upload,
  Image as ImageIcon,
  Ruler,
  CheckCircle,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Trash2,
  Merge,
} from 'lucide-react'
import {
  analyseFloorPlanAsync,
  loadImage,
  mergeRoomRects,
  pixelsPerMetreFromPlanWidth,
  resizeRoomRect,
  roomsToMetres,
} from '@utils/floorPlanAnalyser'
import FloorPlanRoomEditor from '@components/FloorPlanRoomEditor'
import useDialogFocus from '@/hooks/useDialogFocus'

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp']
const MAX_FILE_SIZE_MB = 20
const DEFAULT_PLAN_WIDTH_M = 12

const ROOM_BORDERS = [
  '#33596c',
  '#6b8e9f',
  '#7d9a6a',
  '#b5764f',
  '#8a6a9e',
  '#b39b55',
]

const round = (value, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits

function StepIndicator({ current, total }) {
  return (
    <div className="fimp-steps">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={`fimp-step-dot ${i + 1 === current ? 'active' : i + 1 < current ? 'done' : ''}`}
        />
      ))}
    </div>
  )
}

// Step 1 — Upload
function UploadStep({ onFileSelected, error }) {
  const inputRef = useRef(null)
  const [isDragging, setIsDragging] = useState(false)

  const validate = (file) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return 'Please upload a PNG, JPEG, WebP, or BMP image.'
    }
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      return `File is too large. Maximum size is ${MAX_FILE_SIZE_MB} MB.`
    }
    return null
  }

  const handleFiles = (files) => {
    const file = files[0]
    if (!file) return
    const err = validate(file)
    if (err) {
      onFileSelected(null, err)
      return
    }
    onFileSelected(file, null)
  }

  return (
    <div className="fimp-upload-area">
      <p className="fimp-step-label">Step 1 of 3 — Upload your floor plan</p>
      <p className="fimp-step-hint">
        Upload a photo or scan of an existing floor plan. Walls are detected
        automatically, furniture and text are ignored, and you can correct the
        detected rooms on the next screen before importing.
      </p>

      <div
        className={`fimp-dropzone ${isDragging ? 'dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true) }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click() }}
        aria-label="Upload floor plan image"
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          onChange={(e) => handleFiles(e.target.files)}
          style={{ display: 'none' }}
        />
        <div className="fimp-dropzone-icon">
          <Upload size={32} />
        </div>
        <p className="fimp-dropzone-primary">Drop your floor plan here</p>
        <p className="fimp-dropzone-secondary">or click to browse — PNG, JPEG, WebP, BMP · max {MAX_FILE_SIZE_MB} MB</p>
      </div>

      {error && (
        <div className="fimp-error" role="alert">
          <AlertCircle size={15} />
          {error}
        </div>
      )}

      <div className="fimp-tips">
        <p className="fimp-tips-title">Tips for best results</p>
        <ul>
          <li>Use a clean scan or a straight-down photo with even lighting.</li>
          <li>Walls should be visibly thicker than furniture outlines and text.</li>
          <li>Leave a little white margin around the plan.</li>
        </ul>
      </div>
    </div>
  )
}

// Step 2 — Calibrate, detect, correct
function DetectionStep({
  imageEl,
  analyserProps,
  analysis,
  analysing,
  analysisError,
  rooms,
  pixelsPerMetre,
  planBoundsM,
  selectedRoomIndex,
  furnitureCount,
  onSelectRoom,
  onRoomChange,
  onRemoveRoom,
  onMergeRoom,
  onMeasurePoint,
  measureDistancePx,
  measureLengthM,
  setMeasureLengthM,
  onApplyMeasurement,
  onClearMeasurement,
  projectName,
  setProjectName,
}) {
  const [thresholdMode, setThresholdMode] = useState('auto')
  const [manualThreshold, setManualThreshold] = useState(175)
  const [planWidthDraft, setPlanWidthDraft] = useState(String(analyserProps.planWidthM))
  const [lastPlanWidthM, setLastPlanWidthM] = useState(analyserProps.planWidthM)
  const [measureLengthDraft, setMeasureLengthDraft] = useState(String(measureLengthM))

  // Reset the draft when the committed width changes (e.g. after a measure),
  // without a state-syncing effect.
  if (analyserProps.planWidthM !== lastPlanWidthM) {
    setLastPlanWidthM(analyserProps.planWidthM)
    setPlanWidthDraft(String(analyserProps.planWidthM))
  }

  // Keep the measurement draft in sync with the computed distance too.
  const [lastMeasureLengthM, setLastMeasureLengthM] = useState(measureLengthM)
  if (measureLengthM !== lastMeasureLengthM) {
    setLastMeasureLengthM(measureLengthM)
    setMeasureLengthDraft(String(measureLengthM))
  }

  const selectedRoom = rooms[selectedRoomIndex] ?? null

  const commitPlanWidth = () => {
    const parsed = Number(planWidthDraft)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setPlanWidthDraft(String(analyserProps.planWidthM))
      return
    }
    analyserProps.onPlanWidthCommitted?.(Math.min(200, Math.max(1, parsed)))
  }

  return (
    <div className="fimp-calibrate-area">
      <p className="fimp-step-label">Step 2 of 3 — Calibrate &amp; correct rooms</p>

      <div className="fimp-controls-row">
        <label className="fimp-control-label">
          <span>Project name</span>
          <input
            type="text"
            className="fimp-input"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="e.g. My Apartment"
          />
        </label>

        <div className="fimp-two-col">
          <label className="fimp-control-label">
            <span>
              <Ruler size={13} style={{ display: 'inline', marginRight: 4 }} />
              Overall plan width (m)
            </span>
            <input
              type="number"
              className="fimp-input"
              value={planWidthDraft}
              disabled={analysing}
              min={1}
              max={200}
              step={0.1}
              onChange={(e) => setPlanWidthDraft(e.target.value)}
              onBlur={commitPlanWidth}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.currentTarget.blur()
                }
              }}
            />
            <span className="fimp-control-hint">
              Width of the whole image in metres, or measure a known wall below.
            </span>
          </label>

          <label className="fimp-control-label">
            <span>Wall detection</span>
            <div className="fimp-input-row">
              <select
                className="fimp-input"
                value={thresholdMode}
                onChange={(e) => setThresholdMode(e.target.value)}
              >
                <option value="auto">Auto contrast (Otsu)</option>
                <option value="manual">Manual threshold</option>
              </select>
              <button
                type="button"
                className="fimp-reanalyse-btn"
                onClick={() => analyserProps.onReanalyse?.({
                  planWidthM: analyserProps.planWidthM,
                  threshold: thresholdMode === 'manual' ? manualThreshold : undefined,
                  detailFilter: analyserProps.detailFilter,
                })}
                disabled={analysing || !imageEl}
              >
                {analysing ? 'Analysing…' : 'Re-detect'}
              </button>
            </div>
            <span className="fimp-control-hint">
              {analysis
                ? `Threshold ${analysis.threshold}; detail filter ${analysis.filterRadius}px.`
                : 'Detection removes thin furniture outlines and text.'}
            </span>
          </label>
        </div>

        {thresholdMode === 'manual' && (
          <label className="fimp-control-label">
            <span>Contrast threshold ({manualThreshold})</span>
            <input
              type="range"
              min={40}
              max={240}
              step={5}
              value={manualThreshold}
              onChange={(e) => setManualThreshold(Number(e.target.value))}
              className="fimp-range"
            />
          </label>
        )}

        <label className="fimp-control-label">
          <span>Detail filter ({analyserProps.detailFilter ?? 'auto'})</span>
          <input
            type="range"
            min={0}
            max={4}
            step={1}
            value={analyserProps.detailFilter ?? analysis?.filterRadius ?? 2}
            onChange={(e) => analyserProps.onDetailFilterChange?.(Number(e.target.value))}
            className="fimp-range"
          />
          <span className="fimp-control-hint">
            Raise this when furniture lines survive detection; lower it when thin
            walls disappear. Re-detect after changing it.
          </span>
        </label>

        <div className="fimp-measure-row">
          <button
            type="button"
            className={`fimp-measure-btn ${analyserProps.measuring ? 'active' : ''}`}
            disabled={analysing}
            onClick={() => (analyserProps.measuring
              ? onClearMeasurement()
              : analyserProps.onStartMeasuring?.())}
          >
            <Crosshair size={14} />
            {analyserProps.measuring ? 'Cancel measuring' : 'Measure scale'}
          </button>
          {analyserProps.measuring && (
            <span className="fimp-control-hint">
              {measureDistancePx
                ? `${measureDistancePx.toFixed(1)} px reference. Enter its real length.`
                : 'Click two points on a known distance.'}
            </span>
          )}
          {measureDistancePx > 0 && (
            <div className="fimp-input-row fimp-measure-apply">
              <input
                type="number"
                className="fimp-input"
                min={0.1}
                step={0.1}
                value={measureLengthDraft}
                aria-label="Measured length in metres"
                onChange={(e) => setMeasureLengthDraft(e.target.value)}
                onBlur={() => {
                  const parsed = Number(measureLengthDraft)
                  if (Number.isFinite(parsed) && parsed > 0) setMeasureLengthM(parsed)
                }}
              />
              <button
                type="button"
                className="fimp-reanalyse-btn"
                disabled={analysing}
                onClick={() => {
                  const parsed = Number(measureLengthDraft)
                  if (Number.isFinite(parsed) && parsed > 0) {
                    setMeasureLengthM(parsed)
                    onApplyMeasurement(parsed)
                  }
                }}
              >
                Use scale
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="fimp-preview-wrap">
        {analysing && (
          <div className="fimp-preview-overlay">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}
              className="fimp-spinner"
            />
            <span>Analysing floor plan…</span>
          </div>
        )}
        {analysisError && !analysing && (
          <div className="fimp-preview-overlay fimp-preview-error">
            <AlertCircle size={24} />
            <span>{analysisError}</span>
          </div>
        )}
        {imageEl && (
          <div inert={analysing} style={{ opacity: analysing ? 0.3 : 1, width: '100%' }}>
            <FloorPlanRoomEditor
              image={imageEl}
              rooms={rooms}
              pixelsPerMetre={pixelsPerMetre}
              planBounds={planBoundsM}
              selectedIndex={selectedRoomIndex}
              onSelect={onSelectRoom}
              onRoomChange={onRoomChange}
              measuring={analyserProps.measuring}
              measurePoints={analyserProps.measurePoints}
              onMeasurePoint={onMeasurePoint}
            />
          </div>
        )}
      </div>

      <div className="fimp-editor-toolbar">
        <span className="fimp-editor-selection">
          {selectedRoom
            ? `Room ${selectedRoomIndex + 1} · ${selectedRoom.width.toFixed(1)} × ${selectedRoom.depth.toFixed(1)} m`
            : 'Click a room to move it, or drag its corner to resize.'}
        </span>
        <div className="fimp-editor-actions">
          <button
            type="button"
            className="fimp-tool-btn"
            disabled={analysing || selectedRoomIndex < 0}
            onClick={() => onRemoveRoom(selectedRoomIndex)}
          >
            <Trash2 size={14} />
            Delete
          </button>
          <button
            type="button"
            className="fimp-tool-btn"
            disabled={analysing || selectedRoomIndex < 0 || selectedRoomIndex >= rooms.length - 1}
            onClick={() => onMergeRoom(selectedRoomIndex)}
          >
            <Merge size={14} />
            Merge with next
          </button>
        </div>
      </div>

      {analysis && !analysing && rooms.length === 0 && (
        <div className="fimp-error" role="alert">
          <AlertCircle size={15} />
          No enclosed rooms found. Check the scale, try the manual threshold, or
          add a white margin around the plan.
        </div>
      )}
      {analysis && !analysing && rooms.length > 0 && (
        <p className="fimp-detected-count">
          <CheckCircle size={14} style={{ display: 'inline', marginRight: 5, color: 'var(--text-success)' }} />
          {rooms.length} room{rooms.length !== 1 ? 's' : ''} detected
          · plan {analysis.widthPx / pixelsPerMetre > 0 ? (analysis.widthPx / pixelsPerMetre).toFixed(1) : '—'} ×{' '}
          {(analysis.heightPx / pixelsPerMetre).toFixed(1)} m
          {furnitureCount > 0 && ` · ${furnitureCount} furniture/text mark${furnitureCount === 1 ? '' : 's'} ignored`}
        </p>
      )}
      {analysis?.warnings?.length > 0 && rooms.length > 0 && (
        <p className="fimp-control-hint" role="status">{analysis.warnings.join(' ')}</p>
      )}
    </div>
  )
}

// Step 3 — Review rooms
function ConfirmStep({
  rooms,
  planBoundsM,
  onRoomNameChange,
  onRoomResize,
  onRemoveRoom,
  onMergeRoom,
}) {
  return (
    <div className="fimp-confirm-area">
      <p className="fimp-step-label">Step 3 of 3 — Review detected rooms</p>
      <p className="fimp-step-hint">
        Name each room and fine-tune its dimensions. Removing or merging rooms
        here updates the plan immediately.
      </p>

      {rooms.length === 0 ? (
        <div className="fimp-error" role="alert">
          <AlertCircle size={15} />
          No rooms are left. Go back and re-detect the plan.
        </div>
      ) : (
        <ul className="fimp-room-list">
          {rooms.map((room, i) => (
            <li key={i} className="fimp-room-item">
              <span
                className="fimp-room-swatch"
                style={{ background: ROOM_BORDERS[i % ROOM_BORDERS.length] }}
              />
              <div className="fimp-room-info">
                <input
                  type="text"
                  className="fimp-input fimp-room-name-input"
                  value={room.name ?? `Room ${i + 1}`}
                  onChange={(e) => onRoomNameChange(i, e.target.value)}
                  placeholder={`Room ${i + 1}`}
                  aria-label={`Name for room ${i + 1}`}
                />
                <div className="fimp-room-size-row">
                  <label>
                    <span>W</span>
                    <input
                      type="number"
                      className="fimp-size-input"
                      min={0.5}
                      step={0.1}
                      value={round(room.width)}
                      aria-label={`Width of room ${i + 1} in metres`}
                      onChange={(e) => {
                        const value = Number(e.target.value)
                        if (Number.isFinite(value)) onRoomResize(i, value, room.depth)
                      }}
                    />
                  </label>
                  <span className="fimp-size-times">×</span>
                  <label>
                    <span>D</span>
                    <input
                      type="number"
                      className="fimp-size-input"
                      min={0.5}
                      step={0.1}
                      value={round(room.depth)}
                      aria-label={`Depth of room ${i + 1} in metres`}
                      onChange={(e) => {
                        const value = Number(e.target.value)
                        if (Number.isFinite(value)) onRoomResize(i, room.width, value)
                      }}
                    />
                  </label>
                  <span className="fimp-room-dims">
                    {round(room.width, 1).toFixed(1)} × {round(room.depth, 1).toFixed(1)} m
                    · {(room.width * room.depth).toFixed(1)} m²
                    {planBoundsM ? ` · at ${room.x.toFixed(1)}, ${room.z.toFixed(1)}` : ''}
                  </span>
                </div>
              </div>
              <div className="fimp-room-actions">
                <button
                  type="button"
                  className="fimp-tool-btn"
                  disabled={i === 0}
                  aria-label={`Merge room ${i + 1} with previous`}
                  onClick={() => onMergeRoom(i - 1)}
                >
                  Merge
                </button>
                <button
                  type="button"
                  className="fimp-tool-btn danger"
                  aria-label={`Remove room ${i + 1}`}
                  onClick={() => onRemoveRoom(i)}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ─── Main modal ───────────────────────────────────────────────────────────────

export default function FloorPlanImportModal({ isOpen, onClose, onImport }) {
  const [step, setStep] = useState(1)

  const [imageFile, setImageFile] = useState(null)
  const [uploadError, setUploadError] = useState('')
  const [imageEl, setImageEl] = useState(null)

  const [planWidthM, setPlanWidthM] = useState(DEFAULT_PLAN_WIDTH_M)
  const [detailFilter, setDetailFilter] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [analysing, setAnalysing] = useState(false)
  const [analysisError, setAnalysisError] = useState('')
  const [projectName, setProjectName] = useState('')
  const [isImporting, setIsImporting] = useState(false)
  const [importError, setImportError] = useState('')
  const analysisRequestRef = useRef(0)
  const analysisControllerRef = useRef(null)

  const cancelDetection = useCallback(() => {
    analysisRequestRef.current += 1
    analysisControllerRef.current?.abort()
    analysisControllerRef.current = null
  }, [])

  useEffect(() => {
    if (!isOpen) setAnalysing(false)
    return cancelDetection
  }, [isOpen, cancelDetection])

  const [rooms, setRooms] = useState([])
  const [pixelsPerMetre, setPixelsPerMetre] = useState(0)
  const [planBoundsM, setPlanBoundsM] = useState(null)
  const [selectedRoomIndex, setSelectedRoomIndex] = useState(-1)
  const [furnitureCount, setFurnitureCount] = useState(0)

  const [measuring, setMeasuring] = useState(false)
  const [measurePoints, setMeasurePoints] = useState([])
  const [measureLengthM, setMeasureLengthM] = useState(3)

  const applyAnalysis = useCallback((result, widthM) => {
    const ppm = pixelsPerMetreFromPlanWidth(result, widthM)
    const converted = roomsToMetres(result, ppm)
    setAnalysis(result)
    setPixelsPerMetre(ppm)
    setPlanBoundsM(converted.planBoundsM)
    setRooms(converted.rooms.map((room, index) => ({ ...room, name: `Room ${index + 1}` })))
    setFurnitureCount(result.furniturePx.length)
    setSelectedRoomIndex(converted.rooms.length ? 0 : -1)
    setMeasuring(false)
    setMeasurePoints([])
  }, [])

  const runDetection = useCallback(async (image, { planWidth, threshold, filter }) => {
    cancelDetection()
    const requestId = analysisRequestRef.current
    const controller = new AbortController()
    analysisControllerRef.current = controller
    setAnalysing(true)
    setAnalysisError('')
    try {
      const result = await analyseFloorPlanAsync(image, {
        assumedPlanWidthM: planWidth,
        threshold,
        detailFilter: filter ?? undefined,
      }, { signal: controller.signal })
      if (requestId !== analysisRequestRef.current) return
      applyAnalysis(result, planWidth)
      if (!result.roomsPx.length) {
        setAnalysisError(result.warnings[0] || 'No rooms were detected. Try changing the threshold or scale.')
      }
    } catch (err) {
      if (requestId !== analysisRequestRef.current || err.name === 'AbortError') return
      setAnalysisError(err.message || 'Analysis failed. Try a different image or adjust settings.')
    } finally {
      if (requestId === analysisRequestRef.current) {
        analysisControllerRef.current = null
        setAnalysing(false)
      }
    }
  }, [applyAnalysis, cancelDetection])

  // Load + analyse when the user reaches step 2.
  useEffect(() => {
    if (!isOpen || !imageFile || step !== 2 || analysis) return undefined
    let cancelled = false
    setAnalysing(true)
    loadImage(imageFile)
      .then((img) => {
        if (cancelled) return
        setImageEl(img)
        runDetection(img, { planWidth: planWidthM, filter: detailFilter })
      })
      .catch((err) => {
        if (cancelled) return
        setAnalysing(false)
        setAnalysisError(err.message || 'Could not read that image.')
      })
    return () => {
      cancelled = true
      cancelDetection()
    }
    // Detection only runs on entering step 2; later changes use Re-detect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageFile, step, isOpen])

  const commitPlanWidth = (value) => {
    setPlanWidthM(value)
    if (!analysis) return
    const ppm = pixelsPerMetreFromPlanWidth(analysis, value)
    const converted = roomsToMetres(analysis, ppm)
    const factor = pixelsPerMetre / ppm
    setPixelsPerMetre(ppm)
    setPlanBoundsM(converted.planBoundsM)
    setRooms((previous) => previous.map((room) => ({
      ...room,
      x: round(room.x * factor),
      z: round(room.z * factor),
      width: round(room.width * factor),
      depth: round(room.depth * factor),
      ...(room.vertices ? { vertices: room.vertices.map(([x, z]) => [round(x * factor), round(z * factor)]) } : {}),
    })))
    setMeasurePoints([])
  }

  const reanalyse = ({ planWidthM: width, threshold, detailFilter: filter }) => {
    if (!imageEl) return
    if (Number.isFinite(width)) setPlanWidthM(width)
    setDetailFilter(filter ?? null)
    runDetection(imageEl, { planWidth: width ?? planWidthM, threshold, filter })
  }

  const updateRoom = (index, patch) => {
    setRooms((previous) => previous.map((room, i) => (i === index ? { ...room, ...patch } : room)))
  }

  const removeRoom = (index) => {
    setRooms((previous) => previous.filter((_, i) => i !== index))
    setSelectedRoomIndex((selected) => {
      if (selected < 0) return selected
      if (index < selected) return selected - 1
      if (index === selected) return Math.min(selected, rooms.length - 2)
      return selected
    })
  }

  const mergeRoom = (index) => {
    if (index < 0 || index >= rooms.length - 1) return
    setRooms((previous) => {
      const merged = mergeRoomRects(previous[index], previous[index + 1])
      const next = [...previous]
      next.splice(index, 2, { ...merged, name: previous[index].name })
      return next
    })
    setSelectedRoomIndex((selected) => (selected > index ? selected - 1 : selected))
  }

  const updatePlanBounds = (rect) => {
    if (!planBoundsM) return rect
    return {
      ...rect,
      x: Math.max(0, Math.min(rect.x, planBoundsM.width - 0.5)),
      z: Math.max(0, Math.min(rect.z, planBoundsM.depth - 0.5)),
    }
  }

  const handleRoomChange = (index, rect) => {
    updateRoom(index, updatePlanBounds(rect))
  }

  const measureDistancePx = useMemo(() => {
    if (measurePoints.length !== 2 || !pixelsPerMetre) return 0
    const dx = (measurePoints[1].x - measurePoints[0].x) * pixelsPerMetre
    const dz = (measurePoints[1].z - measurePoints[0].z) * pixelsPerMetre
    return Math.hypot(dx, dz)
  }, [measurePoints, pixelsPerMetre])

  const handleMeasurePoint = (point) => {
    setMeasurePoints((previous) => (previous.length >= 2 ? [point] : [...previous, point]))
  }

  const startMeasuring = () => {
    setMeasuring(true)
    setMeasurePoints([])
  }

  const clearMeasurement = () => {
    setMeasuring(false)
    setMeasurePoints([])
  }

  const applyMeasurement = (lengthM) => {
    if (!analysis || !measureDistancePx) return
    const widthM = (analysis.widthPx * lengthM) / measureDistancePx
    setMeasurePoints([])
    setMeasuring(false)
    commitPlanWidth(Math.max(1, Math.min(200, round(widthM, 2))))
  }

  // ── navigation ──
  const canGoNext = () => {
    if (step === 1) return imageFile !== null
    if (step === 2) return analysis !== null && rooms.length > 0 && !analysing
    return !isImporting && rooms.length > 0
  }

  const handleNext = () => {
    if (step === 1) { setStep(2); return }
    if (step === 2) { setStep(3); return }
    if (step === 3) handleConfirm()
  }

  const handleBack = () => {
    cancelDetection()
    setAnalysing(false)
    if (step > 1) setStep((stepIndex) => stepIndex - 1)
  }

  const handleConfirm = async () => {
    if (!analysis || !pixelsPerMetre || isImporting) return

    const namedRooms = rooms.map((room, i) => ({
      ...room,
      name: (room.name || `Room ${i + 1}`).trim() || `Room ${i + 1}`,
    }))

    setIsImporting(true)
    setImportError('')
    try {
      await onImport({
        name: projectName.trim() || 'Imported Floor Plan',
        rooms: namedRooms,
        planBoundsM,
        imageWidthM: analysis.widthPx / pixelsPerMetre,
        imageDepthM: analysis.heightPx / pixelsPerMetre,
        pixelsPerMetre,
        furnitureCount,
      })
    } catch (error) {
      setImportError(error.message || 'Could not save the imported plan. Your corrections are still here; please try again.')
    } finally {
      setIsImporting(false)
    }
  }

  const handleClose = () => {
    if (isImporting) return
    setImportError('')
    cancelDetection()
    setStep(1)
    setImageFile(null)
    setUploadError('')
    setImageEl(null)
    setAnalysis(null)
    setAnalysisError('')
    setAnalysing(false)
    setWelcomeState()
    onClose()
  }

  const setWelcomeState = () => {
    setProjectName('')
    setRooms([])
    setPlanWidthM(DEFAULT_PLAN_WIDTH_M)
    setDetailFilter(null)
    setPixelsPerMetre(0)
    setPlanBoundsM(null)
    setSelectedRoomIndex(-1)
    setFurnitureCount(0)
    setMeasuring(false)
    setMeasurePoints([])
    setMeasureLengthM(3)
  }

  const dialogRef = useDialogFocus(isOpen, handleClose)
  if (!isOpen) return null

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="modal-overlay"
          onClick={handleClose}
        >
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="modal-content fimp-modal"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-plan-title"
            aria-busy={isImporting}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="fimp-modal-title-row">
                <ImageIcon size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                <h2 id="import-plan-title" className="modal-title">Import Floor Plan</h2>
              </div>
              <div className="fimp-header-right">
                <StepIndicator current={step} total={3} />
                <button className="modal-close" onClick={handleClose} aria-label="Close import floor plan" disabled={isImporting}>
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="fimp-body">
              <AnimatePresence mode="wait">
                {step === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                  >
                    <UploadStep
                      onFileSelected={(file, err) => {
                        cancelDetection()
                        setAnalysing(false)
                        setAnalysisError('')
                        setAnalysis(null)
                        setImageEl(null)
                        setRooms([])
                        setImportError('')
                        setImageFile(file)
                        setUploadError(err || '')
                      }}
                      error={uploadError}
                    />
                  </motion.div>
                )}

                {step === 2 && (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                  >
                    <DetectionStep
                      imageEl={imageEl}
                      analyserProps={{
                        planWidthM,
                        detailFilter,
                        measuring,
                        measurePoints,
                        onPlanWidthCommitted: commitPlanWidth,
                        onReanalyse: reanalyse,
                        onDetailFilterChange: setDetailFilter,
                        onStartMeasuring: startMeasuring,
                      }}
                      analysis={analysis}
                      analysing={analysing}
                      analysisError={analysisError}
                      rooms={rooms}
                      pixelsPerMetre={pixelsPerMetre}
                      planBoundsM={planBoundsM}
                      selectedRoomIndex={selectedRoomIndex}
                      furnitureCount={furnitureCount}
                      onSelectRoom={setSelectedRoomIndex}
                      onRoomChange={handleRoomChange}
                      onRemoveRoom={removeRoom}
                      onMergeRoom={mergeRoom}
                      onMeasurePoint={handleMeasurePoint}
                      measureDistancePx={measureDistancePx}
                      measureLengthM={measureLengthM}
                      setMeasureLengthM={setMeasureLengthM}
                      onApplyMeasurement={applyMeasurement}
                      onClearMeasurement={clearMeasurement}
                      projectName={projectName}
                      setProjectName={setProjectName}
                    />
                  </motion.div>
                )}

                {step === 3 && (
                  <motion.div
                    key="step3"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ConfirmStep
                      rooms={rooms}
                      planBoundsM={planBoundsM}
                      onRoomNameChange={(index, name) => updateRoom(index, { name })}
                      onRoomResize={(index, width, depth) => {
                        const room = rooms[index]
                        if (!room) return
                        updateRoom(index, resizeRoomRect(room, width, depth, planBoundsM))
                      }}
                      onRemoveRoom={removeRoom}
                      onMergeRoom={mergeRoom}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {importError && <p className="fimp-error" role="alert">{importError}</p>}
            <div className="modal-actions fimp-footer">
              <button
                type="button"
                className="modal-button-secondary fimp-back-btn"
                onClick={step === 1 ? handleClose : handleBack}
                disabled={isImporting}
              >
                {step === 1 ? (
                  'Cancel'
                ) : (
                  <>
                    <ChevronLeft size={15} />
                    Back
                  </>
                )}
              </button>

              <button
                type="button"
                className="modal-button-primary"
                onClick={handleNext}
                disabled={!canGoNext()}
              >
                {step === 3 ? (
                  <>
                    <CheckCircle size={15} />
                    {isImporting ? 'Creating…' : 'Create Project'}
                  </>
                ) : (
                  <>
                    Next
                    <ChevronRight size={15} />
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
