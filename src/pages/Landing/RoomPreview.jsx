import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, RotateCcw, Sun, Moon, Move } from 'lucide-react'

const RoomScene = lazy(() => import('./RoomScene'))
const finishes = [
  { name: 'Sage', color: '#bac6ac' },
  { name: 'Sand', color: '#dfd1b8' },
  { name: 'Clay', color: '#c7a08e' },
]

function RoomIllustration({ unavailable = false }) {
  return (
    <div className="room-illustration">
      <svg viewBox="0 0 480 360" role="img" aria-label="Illustrated living room">
        <path d="m55 225 175-96 195 100-175 105Z" fill="#d6c3a4" />
        <path d="M55 225V96l175-79v112Z" fill="#bac6ac" />
        <path d="M230 17 425 107v122L230 129Z" fill="#a4b697" />
        <path d="m90 183 124-58 119 66-129 69Z" fill="#41634c" />
        <path d="m90 183 114 60v36L90 217Z" fill="#35543f" />
        <path d="m204 243 129-52v32l-129 56Z" fill="#567b5d" />
        <ellipse cx="292" cy="268" rx="52" ry="25" fill="#b08a5e" />
        <path d="M279 284v33h27v-33" fill="#927248" />
        <path d="m262 71 67 31v55l-67-31Z" fill="#f6f0df" />
        <path d="m281 98 29 13v28l-29-13Z" fill="#ba825f" />
      </svg>
      <p>{unavailable ? '3D preview is unavailable on this browser.' : 'Preparing your room preview…'}</p>
    </div>
  )
}

class PreviewBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onUnavailable() }
  render() { return this.state.failed ? <RoomIllustration unavailable /> : this.props.children }
}

function supportsWebGL() {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return Boolean(context)
  } catch {
    return false
  }
}

export default function RoomPreview() {
  const reduceMotion = useReducedMotion()
  const [available, setAvailable] = useState(true)
  const [ready, setReady] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [finish, setFinish] = useState(finishes[0])
  const [evening, setEvening] = useState(false)
  const [rotated, setRotated] = useState(false)
  const controlsRef = useRef(null)
  const stageRef = useRef(null)

  useEffect(() => {
    const stage = stageRef.current
    let idle
    let timer
    let scheduled = false
    const prepare = () => {
      setAvailable(supportsWebGL())
      setReady(true)
    }
    const schedule = () => {
      if (scheduled) return
      scheduled = true
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(prepare, { timeout: 2000 })
      else timer = window.setTimeout(prepare, 0)
    }
    let observer
    const observe = () => {
      if (scheduled) return
      observer?.disconnect()
      const visibility = stage.clientHeight <= window.innerHeight ? 1 : window.innerHeight / stage.clientHeight * 0.95
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting || entry.intersectionRatio < visibility) return
        observer.disconnect()
        if (document.readyState === 'complete') schedule()
        else window.addEventListener('load', schedule, { once: true })
      }, { threshold: visibility })
      observer.observe(stage)
    }
    const resize = new ResizeObserver(observe)
    resize.observe(stage)
    window.addEventListener('resize', observe)
    observe()
    return () => {
      observer?.disconnect()
      resize.disconnect()
      window.removeEventListener('resize', observe)
      window.removeEventListener('load', schedule)
      if (idle !== undefined) window.cancelIdleCallback(idle)
      window.clearTimeout(timer)
    }
  }, [])

  const markUnavailable = () => {
    const preview = stageRef.current.closest('.room-preview')
    if (preview.contains(document.activeElement)) preview.focus()
    setAvailable(false)
  }

  const rotate = (horizontal, vertical = 0) => {
    const controls = controlsRef.current
    if (!controls) return
    controls.setAzimuthalAngle(controls.getAzimuthalAngle() + horizontal)
    controls.setPolarAngle(controls.getPolarAngle() + vertical)
    setRotated(true)
  }

  const reset = () => {
    setFinish(finishes[0])
    setEvening(false)
    controlsRef.current?.reset()
    setRotated(false)
  }

  return (
    <section className={`room-preview ${evening ? 'room-preview-evening' : ''}`} aria-label="Interactive room preview" tabIndex={-1}>
      <div className="room-preview-heading">
        <span className="preview-title">Sample room</span>
        <span className="preview-dimension">5 × 4 m</span>
      </div>
      <div className="room-preview-stage" ref={stageRef}>
        {available && ready ? <PreviewBoundary onUnavailable={markUnavailable}>
          <Suspense fallback={<RoomIllustration />}>
            <RoomScene wallColor={finish.color} evening={evening} controlsRef={controlsRef} onReady={setSceneReady} onRotate={() => setRotated(true)} interactive={!reduceMotion} />
          </Suspense>
        </PreviewBoundary> : <RoomIllustration unavailable={!available} />}
        {available && sceneReady && <span className="preview-drag-hint"><Move size={14} aria-hidden="true" /> Drag to look around</span>}
        <fieldset disabled={!available || !sceneReady} className="preview-camera-tools" aria-label="Room view controls">
          <button type="button" aria-label="Rotate room left" onClick={() => rotate(-Math.PI / 8)}><ArrowLeft size={16} /></button>
          <button type="button" aria-label="Rotate room right" onClick={() => rotate(Math.PI / 8)}><ArrowRight size={16} /></button>
          <button type="button" aria-label="Tilt room view up" onClick={() => rotate(0, -0.15)}><ArrowUp size={16} /></button>
          <button type="button" aria-label="Tilt room view down" onClick={() => rotate(0, 0.15)}><ArrowDown size={16} /></button>
          <button type="button" aria-label="Reset room preview" onClick={reset}><RotateCcw size={16} /></button>
        </fieldset>
      </div>
      <fieldset disabled={!available || !sceneReady} className="preview-design-controls" aria-label="Room appearance">
        <div className="preview-finishes" role="group" aria-label="Wall finish">
          <span className="preview-control-label">Wall finish</span>
          <div className="preview-swatches">
            {finishes.map((option) => (
              <button key={option.name} type="button" aria-label={`${option.name} walls`} aria-pressed={finish.name === option.name} title={`${option.name} walls`} onClick={() => setFinish(option)}>
                <span style={{ backgroundColor: option.color }} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
        <div className="preview-lighting" role="group" aria-label="Room lighting">
          <button type="button" aria-pressed={!evening} onClick={() => setEvening(false)}><Sun size={15} aria-hidden="true" /><span>Daylight</span></button>
          <button type="button" aria-pressed={evening} onClick={() => setEvening(true)}><Moon size={15} aria-hidden="true" /><span>Evening</span></button>
        </div>
      </fieldset>
      <p className="preview-caption" role="status">{available ? `${finish.name} walls · ${evening ? 'Evening' : 'Daylight'}${rotated ? ' · View rotated' : ''}` : 'Static room illustration'}<span>Interactive sample, not your saved project.</span></p>
    </section>
  )
}
