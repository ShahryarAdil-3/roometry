import { useEffect, useRef, useState } from 'react'
import { useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion'
import * as motion from 'framer-motion/m'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, Ruler } from 'lucide-react'
import Brand from '@components/Brand'
import ThemeToggle from '@components/ThemeToggle'
import useMediaQuery from '../../hooks/useMediaQuery'
import { EASE_OUT, revealOnScroll } from '../../motion/tokens'
import RoomPreview from './RoomPreview'
import './Landing.css'

const toolkit = [
  {
    index: 'A-01',
    figure: 'draw',
    title: 'Draw rooms to scale',
    copy: 'Draw rooms on a metre grid and set each room’s width, depth and height. Or import a floor plan image and refine the rooms it detects.',
  },
  {
    index: 'A-02',
    figure: 'import',
    title: 'Import a floor plan',
    copy: 'Upload a clean scan or a straight-down photo, set the plan’s width in metres, and let Roometry detect the rooms automatically.',
  },
  {
    index: 'A-03',
    figure: 'furniture',
    title: 'Place furniture',
    copy: 'Place, resize and rotate six built-in furniture types — sofa, chair, table, bed, desk and cabinet — or start from the bundled sample and add your own GLB uploads.',
  },
  {
    index: 'A-04',
    figure: 'view3d',
    title: 'See the same room in 3D',
    copy: 'Switch between 2D plan and 3D view, orbit the room or walk it in First Person, try materials, and run a sunlight study for a date and latitude.',
  },
  {
    index: 'A-05',
    figure: 'undo',
    title: 'Undo and redo',
    copy: 'Undo and redo edits during your current session, so a wrong move never means starting over.',
  },
  {
    index: 'A-06',
    figure: 'export',
    title: 'Save and export',
    copy: 'Guest projects stay in this browser. Sign in to save projects to the cloud, and export your 2D plans as SVG or PNG files.',
  },
]

const toolFigures = {
  draw: (
    <svg viewBox="0 0 132 76" className="line-svg" aria-hidden="true">
      <path d="M20 12h92v52H20z" className="wall" />
      <path d="M62 12v24H20M62 36h50" />
      <path d="M20 68h92M20 65v6M112 65v6" className="hair dashed" />
      <rect x="28" y="20" width="26" height="16" rx="2" className="hair" />
    </svg>
  ),
  import: (
    <svg viewBox="0 0 132 76" className="line-svg" aria-hidden="true">
      <rect x="18" y="10" width="96" height="56" rx="3" className="hair" />
      <rect x="24" y="16" width="84" height="44" className="detect" />
      <rect x="24" y="36" width="84" height="2" className="scan" />
      <path d="M52 16v44M24 42h40" className="hair" />
    </svg>
  ),
  furniture: (
    <svg viewBox="0 0 132 76" className="line-svg" aria-hidden="true">
      <rect x="26" y="20" width="80" height="36" rx="5" />
      <path d="M26 30h80M38 20v36M94 20v36" />
      <rect x="20" y="14" width="92" height="48" className="dashed" />
      <rect x="16" y="10" width="8" height="8" className="fill" />
      <rect x="108" y="10" width="8" height="8" className="fill" />
      <rect x="16" y="58" width="8" height="8" className="fill" />
      <rect x="108" y="58" width="8" height="8" className="fill" />
    </svg>
  ),
  view3d: (
    <svg viewBox="0 0 132 76" className="line-svg" aria-hidden="true">
      <path d="M28 56 66 38l38 18-38 18z" />
      <path d="M28 56V28l38-18 38 18v28" className="wall" />
      <path d="M28 28l38 18 38-18M66 46v28" className="hair" />
      <circle cx="106" cy="18" r="6" className="fill" />
      <path d="M106 5v3M118 10l-2 2M94 10l2 2" className="hair" />
    </svg>
  ),
  undo: (
    <svg viewBox="0 0 132 76" className="line-svg" aria-hidden="true">
      <path d="M34 44a24 20 0 1 1 24 20H44" />
      <path d="M34 44l-8-8M34 44l10-5" />
      <path d="M84 44a14 12 0 1 0 14-12" className="hair" />
      <circle cx="98" cy="32" r="3" className="fill" />
      <path d="M44 64h44" className="hair dashed" />
    </svg>
  ),
  export: (
    <svg viewBox="0 0 132 76" className="line-svg" aria-hidden="true">
      <path d="M40 10h38l14 14v42H40z" />
      <path d="M78 10v14h14" className="hair" />
      <path d="M66 34v24M56 48l10 10 10-10" />
      <path d="M24 46v20h84V46" className="hair" />
    </svg>
  ),
}

function ImportVisual() {
  return (
    <figure className="story-visual" aria-hidden="true">
      <div className="story-visual-head"><span>Import floor plan</span><span>Step 1 of 3</span></div>
      <div className="story-visual-body">
        <svg viewBox="0 0 420 220" className="line-svg">
          <rect x="26" y="14" width="368" height="192" rx="4" className="hair" />
          <path d="M64 42h150v120H64zM214 42h110v64H214zM214 106h110v56H214z" className="wall" />
          <rect x="70" y="48" width="138" height="108" className="detect" />
          <rect x="220" y="48" width="98" height="52" className="detect" />
          <rect x="220" y="112" width="98" height="44" className="detect" />
          <rect x="54" y="97" width="310" height="3" className="scan" />
          <rect x="88" y="64" width="56" height="26" rx="3" className="hair" />
          <circle cx="94" cy="122" r="10" className="hair" />
        </svg>
      </div>
      <div className="story-chips">
        <span className="story-chip">Auto contrast (Otsu)</span>
        <span className="story-chip">Plan width 12.0 m</span>
        <span className="story-chip story-chip-strong">Detect rooms</span>
      </div>
    </figure>
  )
}

function CorrectVisual() {
  return (
    <figure className="story-visual" aria-hidden="true">
      <div className="story-visual-head"><span>Review detected rooms</span><span>Step 3 of 3</span></div>
      <div className="story-visual-body story-split">
        <div className="story-plan">
          <svg viewBox="0 0 200 190" className="line-svg">
            <rect x="8" y="8" width="184" height="174" rx="4" className="hair" />
            <path d="M34 30h132v128H34zM34 94h66v64M100 94h66v64" className="wall" />
            <rect x="38" y="34" width="124" height="56" className="detect detect-strong" />
            <rect x="38" y="98" width="58" height="56" className="detect" />
            <rect x="104" y="98" width="58" height="56" className="detect" />
            <rect x="70" y="46" width="46" height="20" rx="2" className="hair" />
          </svg>
        </div>
        <div className="story-review">
          <div className="story-review-row" data-selected="true">
            <div className="story-review-name"><strong>Living room</strong><span className="story-review-fields">W 5.0 m · D 4.0 m</span></div>
            <div className="story-review-actions">
              <span className="story-review-chip story-review-chip-strong">Merge with previous</span>
              <span className="story-review-chip">Remove</span>
            </div>
          </div>
          <div className="story-review-row">
            <div className="story-review-name"><strong>Kitchen</strong><span className="story-review-fields">W 3.2 m · D 2.8 m</span></div>
          </div>
          <div className="story-review-row">
            <div className="story-review-name"><strong>Bedroom</strong><span className="story-review-fields">W 3.2 m · D 2.8 m</span></div>
          </div>
        </div>
      </div>
      <div className="story-chips">
        <span className="story-chip">Edit width and depth</span>
        <span className="story-chip story-chip-strong">Merge or remove rooms</span>
      </div>
    </figure>
  )
}

function ViewVisual() {
  return (
    <figure className="story-visual" aria-hidden="true">
      <div className="story-visual-head"><span>3D view</span><span>Same rooms, new angle</span></div>
      <div className="story-visual-body">
        <svg viewBox="0 0 420 230" className="line-svg">
          <path d="M92 150 206 96l118 54-118 56z" />
          <path d="M92 150V72l114-52 118 52v78" className="wall" />
          <path d="M92 72l114 54 118-54M206 126v80" className="hair" />
          <path d="M152 150l32-15 16 8-32 15z" className="fill-soft" />
          <path d="M204 138l30-14 12 6-30 14z" className="fill-soft" />
          <circle cx="214" cy="132" r="13" className="hair" />
          <path d="M296 40a92 92 0 0 1 86 96" className="dashed" />
          <circle cx="362" cy="64" r="9" className="fill" />
          <path d="M362 64 300 148" className="dashed hair" />
          <path d="M52 190h316" className="hair" />
        </svg>
      </div>
      <div className="story-chips">
        <span className="story-chip story-chip-strong">3D view</span>
        <span className="story-chip">Orbit</span>
        <span className="story-chip">First Person</span>
        <span className="story-chip">Sunlight study · 14:30</span>
      </div>
    </figure>
  )
}

const chapters = [
  {
    number: '01',
    title: 'Import the floor plan',
    copy: 'Upload a clean scan or a straight-down photo. Set the plan’s width in metres and let Roometry detect the rooms, with automatic contrast or a manual threshold.',
    Visual: ImportVisual,
  },
  {
    number: '02',
    title: 'Correct the rooms',
    copy: 'Review the detected rooms. Rename them, type exact width and depth in metres, merge a room with the previous one, or remove rooms you don’t need.',
    Visual: CorrectVisual,
  },
  {
    number: '03',
    title: 'Step into 3D',
    copy: 'Switch to 3D view for the same rooms. Orbit the layout, walk it in First Person, try materials, and check how sunlight falls on a date and time.',
    Visual: ViewVisual,
  },
]

// Crossfade windows for the pinned stage layers, keyed to scroll progress.
const LAYER_MOTION = [
  { opacity: [[0, 0.3, 0.38], [1, 1, 0]], y: [[0, 0.3, 0.38], [0, 0, -18]] },
  { opacity: [[0.3, 0.38, 0.62, 0.7], [0, 1, 1, 0]], y: [[0.3, 0.38, 0.62, 0.7], [18, 0, 0, -18]] },
  { opacity: [[0.62, 0.7], [0, 1]], y: [[0.62, 0.7], [18, 0]] },
]

// Hairline progress bar fixed to the top of the landing page. Like a scale
// rule on a drawing sheet it fills as the page scrolls.
function ScrollProgress() {
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 })

  if (reduceMotion) return null

  return <motion.div className="scroll-progress" aria-hidden="true" style={{ scaleX }} />
}

function HeroLine({ children, delay, reduceMotion }) {
  return (
    <span className="hero-line-mask">
      <motion.span
        className="hero-line"
        initial={reduceMotion ? false : { y: '112%' }}
        animate={reduceMotion ? undefined : { y: '0%' }}
        transition={reduceMotion ? undefined : { duration: 0.8, delay, ease: EASE_OUT }}
      >
        {children}
      </motion.span>
    </span>
  )
}

function StoryLayer({ progress, index, active, children }) {
  const layerRef = useRef(null)
  const timing = LAYER_MOTION[index]
  const opacity = useTransform(progress, timing.opacity[0], timing.opacity[1])
  const y = useTransform(progress, timing.y[0], timing.y[1])

  // Painted straight to the node: binding opacity through `style` makes Motion
  // replace it with a native view-timeline animation that overrides the value.
  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return undefined
    const paint = (opacityValue, yValue) => {
      layer.style.opacity = opacityValue
      layer.style.transform = `translate3d(0, ${yValue}px, 0)`
    }
    const paintOpacity = (value) => paint(value, y.get())
    const paintY = (value) => paint(opacity.get(), value)
    paint(opacity.get(), y.get())
    const stopOpacity = opacity.on('change', paintOpacity)
    const stopY = y.on('change', paintY)
    return () => {
      stopOpacity()
      stopY()
    }
  }, [opacity, y])

  return (
    <div ref={layerRef} className="story-layer" data-step={index} aria-hidden={!active} style={{ pointerEvents: active ? 'auto' : 'none' }}>
      {children}
    </div>
  )
}

// On wide screens the three chapters stay pinned while one drafting sheet
// cycles from import to correction to 3D as the reader scrolls. Narrow windows
// and reduced motion get the plain stacked chapters with every sheet at rest.
function StorySection() {
  const reduceMotion = useReducedMotion()
  const isWide = useMediaQuery('(min-width: 901px)')
  const pinned = !reduceMotion && isWide
  const trackRef = useRef(null)
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] })
  const [activeStep, setActiveStep] = useState(0)

  useMotionValueEvent(scrollYProgress, 'change', (value) => {
    if (!pinned) return
    const next = value < 0.33 ? 0 : value < 0.66 ? 1 : 2
    setActiveStep((current) => (current === next ? current : next))
  })

  return (
    <section className="story-section" id="how-it-works" aria-labelledby="story-title">
      <div className="story-track" ref={trackRef} data-pinned={pinned ? 'true' : 'false'}>
        <div className="story-pin" data-active-step={pinned ? activeStep : 'all'}>
          <div className="landing-section-head">
            <div className="landing-section-heading">
              <h2 id="story-title">From a floor plan to a room you can walk</h2>
              <p>Follow one plan through import, correction and 3D. Scroll to step through the drawing sheet.</p>
            </div>
            <span className="section-rule" aria-hidden="true" />
          </div>
          {pinned ? (
            <div className="story-layout">
              <div className="story-stage">
                {chapters.map((chapter, index) => {
                  const { Visual } = chapter
                  return (
                    <StoryLayer key={chapter.title} progress={scrollYProgress} index={index} active={activeStep === index}>
                      <Visual />
                    </StoryLayer>
                  )
                })}
              </div>
              <ol className="story-chapters">
                {chapters.map((chapter, index) => {
                  const active = activeStep === index
                  return (
                    <li key={chapter.title} className="story-step" data-active={active ? 'true' : 'false'}>
                      <span className="story-step-number">{chapter.number}</span>
                      <h3>{chapter.title}</h3>
                      <p>{chapter.copy}</p>
                    </li>
                  )
                })}
              </ol>
              <div className="story-progress" aria-hidden="true">
                <motion.span className="story-progress-fill" style={{ scaleX: scrollYProgress }} />
              </div>
            </div>
          ) : (
            <ol className="story-stack">
              {chapters.map((chapter) => {
                const { Visual } = chapter
                return (
                  <li key={chapter.title} className="story-step" data-active="all">
                    <Visual />
                    <div className="story-step-copy">
                      <span className="story-step-number">{chapter.number}</span>
                      <h3>{chapter.title}</h3>
                      <p>{chapter.copy}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </section>
  )
}

function FeatureCard({ item, index, reduceMotion }) {
  return (
    <motion.article
      className="feature-card"
      whileHover={reduceMotion ? undefined : { y: -4 }}
      {...revealOnScroll(reduceMotion, { y: 20, duration: 0.5, delay: (index % 2) * 0.07 })}
    >
      <div className="feature-figure">{toolFigures[item.figure]}</div>
      <div className="feature-card-body">
        <span className="feature-index">{item.index}</span>
        <h3>{item.title}</h3>
        <p>{item.copy}</p>
      </div>
    </motion.article>
  )
}

export default function Landing() {
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const enterGuest = () => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    navigate('/dashboard')
  }
  const heroFade = (delay, { y = 14, duration = 0.6 } = {}) => (
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y },
          animate: { opacity: 1, y: 0 },
          transition: { duration, delay, ease: EASE_OUT },
        }
  )

  // The hero sheet tilts toward the pointer; the spring keeps it from snapping.
  const tiltY = useMotionValue(0)
  const tiltX = useMotionValue(0)
  const rotateY = useSpring(tiltY, { stiffness: 120, damping: 20, mass: 0.4 })
  const rotateX = useSpring(tiltX, { stiffness: 120, damping: 20, mass: 0.4 })
  const tiltHero = (event) => {
    if (reduceMotion || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width - 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5
    tiltY.set(px * 8)
    tiltX.set(-py * 5)
  }
  const restHero = () => {
    tiltY.set(0)
    tiltX.set(0)
  }

  return (
    <div className="landing-shell">
      <ScrollProgress />
      <header className="landing-header">
        <Link to="/" className="landing-logo" aria-label="Roometry home"><Brand /></Link>
        <nav className="landing-nav" aria-label="Main navigation">
          <a href="#how-it-works" className="landing-nav-link landing-nav-explore">How it works</a>
          <Link to="/dashboard" className="landing-nav-link landing-nav-projects">My Projects</Link>
          <ThemeToggle showLabel={false} />
          <Link to="/login" className="landing-nav-link">Sign in</Link>
          <Link to="/register" className="landing-nav-button">Create account <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className="hero-section" aria-labelledby="landing-hero-title">
          <div className="hero-content">
            <h1 className="hero-title" id="landing-hero-title">
              <HeroLine delay={0.05} reduceMotion={reduceMotion}>Plan in 2D.</HeroLine>
              <br />
              <HeroLine delay={0.13} reduceMotion={reduceMotion}>Furnish it.</HeroLine>
              <br />
              <HeroLine delay={0.21} reduceMotion={reduceMotion}>See it in 3D.</HeroLine>
            </h1>
            <motion.p className="hero-description" {...heroFade(0.26)}>Roometry is a floor planner that runs in your browser. Draw rooms to scale or import a floor plan image, arrange furniture, and walk the same layout in 3D.</motion.p>
            <motion.div className="hero-buttons" {...heroFade(0.34)}>
              <button type="button" className="hero-button-primary" onClick={enterGuest}>Try without an account <ArrowRight size={18} aria-hidden="true" /></button>
              <Link to="/register" className="hero-button-secondary">Start Designing <ArrowUpRight size={17} aria-hidden="true" /></Link>
            </motion.div>
            <motion.div className="hero-meta" {...heroFade(0.42)}>
              <span className="hero-meta-item"><Check size={14} aria-hidden="true" /> No installation. No account needed to try it.</span>
              <span className="hero-meta-item"><Ruler size={14} aria-hidden="true" /> Best on a desktop or laptop screen.</span>
            </motion.div>
          </div>
          <motion.div
            className="hero-visual"
            onPointerMove={tiltHero}
            onPointerLeave={restHero}
            style={reduceMotion ? undefined : { rotateX, rotateY, transformPerspective: 1400 }}
            {...(reduceMotion
              ? {}
              : {
                  initial: { opacity: 0, y: 22 },
                  animate: { opacity: 1, y: 0 },
                  transition: { duration: 0.75, delay: 0.18, ease: EASE_OUT },
                })}
          >
            <RoomPreview />
          </motion.div>
        </section>

        <StorySection />

        <section className="toolkit-section" aria-labelledby="toolkit-title">
          <div className="landing-section-head">
            <div className="landing-section-heading">
              <h2 id="toolkit-title">What you can do in Roometry</h2>
              <p>The same tools you meet in the editor: a 2D planner, a 3D view of the same rooms, and simple ways to keep and export the plan.</p>
            </div>
            <span className="section-rule" aria-hidden="true" />
          </div>
          <div className="features-grid">
            {toolkit.map((item, index) => (
              <FeatureCard key={item.index} item={item} index={index} reduceMotion={reduceMotion} />
            ))}
          </div>
        </section>

        <motion.section className="final-cta" {...revealOnScroll(reduceMotion, { y: 22, duration: 0.6 })}>
          <div><h2>Plan a room in your browser</h2><p>Try the planner as a guest, or create an account to save projects to the cloud. Guest projects stay in this browser.</p></div>
          <div className="final-cta-actions">
            <Link to="/register" className="final-cta-button-primary">Create account <ArrowUpRight size={18} aria-hidden="true" /></Link>
            <button type="button" className="final-cta-button-secondary" onClick={enterGuest}>Try Demo <ArrowRight size={18} aria-hidden="true" /></button>
            <span>Best on a desktop or laptop screen.</span>
          </div>
        </motion.section>
      </main>
      <footer className="landing-footer">
        <div className="landing-footer-content"><div><Link to="/" className="landing-footer-logo" aria-label="Roometry home"><Brand /></Link><p>A browser floor planner for homes, studies and small offices.</p></div><nav className="landing-footer-links" aria-label="Footer navigation"><Link to="/" className="landing-footer-link">Home</Link><Link to="/dashboard" className="landing-footer-link">Dashboard</Link><Link to="/login" className="landing-footer-link">Sign in</Link><Link to="/register" className="landing-footer-link">Create account</Link></nav></div>
        <div className="landing-footer-bottom"><p>© {new Date().getFullYear()} Roometry</p><p>2D floor plans and 3D walkthroughs in the browser.</p></div>
      </footer>
    </div>
  )
}
