import { useRef, useState } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, Cuboid, Map, Download, Ruler, MousePointer2 } from 'lucide-react'
import Brand from '@components/Brand'
import ThemeToggle from '@components/ThemeToggle'
import useMediaQuery from '../../hooks/useMediaQuery'
import { EASE_OUT, revealOnScroll } from '../../motion/tokens'
import RoomPreview from './RoomPreview'
import './Landing.css'

const features = [
  { title: 'Draw rooms to scale', description: 'Draw a floor plan with real measurements, or import a floor plan image and refine each room.' },
  { title: 'Place furniture', description: 'Place, resize and rotate six built-in furniture types. Explore a bundled sample or your own GLB uploads.' },
  { title: 'See the room in 3D', description: 'Switch to 3D to explore your layout, try materials, and check how sunlight enters your rooms.' },
  { title: 'Undo and redo', description: 'Undo and redo edits during your current session, without starting over.' },
  { title: 'Save projects', description: 'Guest projects stay in this browser. Sign in to save your projects to the cloud.' },
  { title: 'Export 2D plans', description: 'Export your 2D plans as SVG or PNG files to share or keep for reference.' },
]

const capabilities = [
  { icon: Map, title: 'Plan in 2D', detail: 'Real measurements' },
  { icon: Cuboid, title: 'Explore in 3D', detail: 'Orbit and first-person views' },
  { icon: Download, title: 'Keep your plans', detail: 'SVG and PNG exports' },
  { icon: MousePointer2, title: 'Start as a guest', detail: 'No sign-up needed' },
]

function PlanDrawing() {
  return (
    <svg viewBox="0 0 260 170" aria-hidden="true">
      <path d="M40 22h180v100h-74M116 122H40z" />
      <path d="M116 122v-26" />
      <path d="M116 96a26 26 0 0 1 26 26" className="dashed" />
      <rect x="56" y="34" width="58" height="24" rx="3" />
      <path d="M56 42h58M66 34v24M104 34v24" />
      <circle cx="88" cy="84" r="12" />
      <rect x="164" y="36" width="40" height="52" rx="2" />
      <path d="M164 46h40M196 41h5v10h-5" />
      <path d="M40 140h180M40 135v10M220 135v10" />
      <text x="130" y="161" textAnchor="middle">5.0 m</text>
    </svg>
  )
}

function PlaceDrawing() {
  return (
    <svg viewBox="0 0 260 170" aria-hidden="true">
      <path d="M44 26h172v106H44z" className="hair" />
      <rect x="78" y="58" width="96" height="40" rx="5" />
      <path d="M78 68h96M90 58v40M162 58v40" />
      <rect x="72" y="52" width="108" height="52" className="dashed" />
      <rect x="68" y="48" width="8" height="8" className="fill" />
      <rect x="176" y="48" width="8" height="8" className="fill" />
      <rect x="68" y="100" width="8" height="8" className="fill" />
      <rect x="176" y="100" width="8" height="8" className="fill" />
      <path d="M196 104l16 7-7 2-2 7z" className="fill" />
    </svg>
  )
}

function ExploreDrawing() {
  return (
    <svg viewBox="0 0 260 170" aria-hidden="true">
      <path d="M50 112L130 72 210 112 130 152z" />
      <path d="M50 112V48l80-40 80 40v64" />
      <path d="M50 48l80 40 80-40M130 88v64" className="hair" />
      <path d="M100 114l26-13 14 8-26 13z" className="fill-soft" />
    </svg>
  )
}

const workflowSteps = [
  {
    number: '01',
    title: 'Draw the room',
    copy: 'Draw rooms to size or import a floor plan image. Adjust the dimensions until they match your space.',
    Drawing: PlanDrawing,
  },
  {
    number: '02',
    title: 'Arrange the furniture',
    copy: 'Drag pieces into place, resize and rotate them, and pick materials for walls and floors.',
    Drawing: PlaceDrawing,
  },
  {
    number: '03',
    title: 'Walk through in 3D',
    copy: 'Orbit the room or step inside it, check the sunlight, save your project, and export a 2D plan.',
    Drawing: ExploreDrawing,
  },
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

// On wide screens the three steps stay pinned while the drawings take turns in
// full ink as the reader scrolls. Narrow windows and reduced motion get the
// plain stacked grid with every step drawn at full strength.
function WorkflowSection() {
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
    <section className="workflow-section" id="how-it-works" aria-labelledby="workflow-title">
      <div className="workflow-track" ref={trackRef} data-pinned={pinned ? 'true' : 'false'}>
        <div className="workflow-pin" data-active-step={pinned ? activeStep : 'all'}>
          <motion.div
            className="landing-section-heading"
            {...revealOnScroll(reduceMotion, { y: 16, duration: 0.5 })}
          >
            <h2 id="workflow-title">How it works</h2>
            <p>Three steps from an empty page to a room you can walk through.</p>
          </motion.div>
          <div className="workflow-grid">
            {workflowSteps.map((step, index) => {
              const active = activeStep === index
              const { Drawing } = step
              const stepMotion = pinned
                ? {
                    initial: false,
                    animate: { opacity: active ? 1 : 0.42, y: active ? 0 : 8 },
                    transition: { duration: 0.45, ease: EASE_OUT },
                  }
                : {}
              return (
                <motion.article
                  key={step.title}
                  className="workflow-step"
                  data-active={pinned ? (active ? 'true' : 'false') : 'all'}
                  style={{ '--step-ink': pinned ? (active ? 1 : 0) : 1 }}
                  {...stepMotion}
                >
                  <div className="workflow-drawing"><Drawing /></div>
                  <div className="workflow-step-copy">
                    <span className="workflow-step-number">{step.number}</span>
                    <div><h3>{step.title}</h3><p>{step.copy}</p></div>
                  </div>
                </motion.article>
              )
            })}
          </div>
          {pinned && (
            <div className="workflow-progress" aria-hidden="true">
              <motion.span className="workflow-progress-fill" style={{ scaleX: scrollYProgress }} />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function FeatureCard({ feature, index, reduceMotion }) {
  return (
    <motion.article
      className="feature-card"
      whileHover={reduceMotion ? undefined : { y: -3 }}
      {...revealOnScroll(reduceMotion, { y: 20, duration: 0.5, delay: (index % 2) * 0.07 })}
    >
      <h3>{feature.title}</h3>
      <p>{feature.description}</p>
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
              <HeroLine delay={0.05} reduceMotion={reduceMotion}>Draw your room.</HeroLine>
              <br className="hero-break-first" />
              <HeroLine delay={0.13} reduceMotion={reduceMotion}>Place the furniture.</HeroLine>
              <br />
              <HeroLine delay={0.21} reduceMotion={reduceMotion}>See it in 3D.</HeroLine>
            </h1>
            <motion.p className="hero-description" {...heroFade(0.26)}>Roometry is a floor planner that runs in your browser. Draw rooms to scale in 2D, arrange furniture, then switch to 3D to walk the layout.</motion.p>
            <motion.div className="hero-buttons" {...heroFade(0.34)}>
              <button type="button" className="hero-button-primary" onClick={enterGuest}>Try without an account <ArrowRight size={18} aria-hidden="true" /></button>
              <Link to="/register" className="hero-button-secondary">Start Designing <ArrowUpRight size={17} aria-hidden="true" /></Link>
            </motion.div>
            <motion.p className="hero-note" {...heroFade(0.42)}><Check size={14} aria-hidden="true" /> No design experience needed. No installation.</motion.p>
            <motion.div className="hero-desktop-note" {...heroFade(0.5)}><Ruler size={16} aria-hidden="true" /><span>Explore here. Create on a desktop or laptop.</span></motion.div>
          </div>
          <motion.div
            className="hero-visual"
            {...(reduceMotion
              ? {}
              : {
                  initial: { opacity: 0, y: 22, scale: 0.985 },
                  animate: { opacity: 1, y: 0, scale: 1 },
                  transition: { duration: 0.75, delay: 0.18, ease: EASE_OUT },
                })}
          >
            <RoomPreview />
          </motion.div>
        </section>

        <section className="landing-capabilities" aria-label="Ways to plan and save">
          {capabilities.map((item, index) => {
            const Icon = item.icon
            return (
              <motion.span
                key={item.title}
                {...revealOnScroll(reduceMotion, { y: 10, duration: 0.45, delay: index * 0.06 })}
              >
                <Icon size={19} aria-hidden="true" /><strong>{item.title}</strong><span>{item.detail}</span>
              </motion.span>
            )
          })}
        </section>

        <WorkflowSection />

        <section className="feature-section" aria-labelledby="features-title">
          <motion.div
            className="landing-section-heading"
            {...revealOnScroll(reduceMotion, { y: 16, duration: 0.5 })}
          >
            <h2 id="features-title">What Roometry does</h2>
            <p>A 2D planner and a 3D view of the same room, with no design software to learn.</p>
          </motion.div>
          <div className="features-grid">
            {features.map((feature, index) => (
              <FeatureCard key={feature.title} feature={feature} index={index} reduceMotion={reduceMotion} />
            ))}
          </div>
        </section>

        <motion.section className="final-cta" {...revealOnScroll(reduceMotion, { y: 22, duration: 0.6 })}>
          <div><h2>Plan a room in your browser</h2><p>Try the tools as a guest, or create an account to save projects to the cloud. Guest projects stay in this browser.</p></div>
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
