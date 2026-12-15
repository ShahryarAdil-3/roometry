import { motion, useReducedMotion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, Cuboid, Map, Download, Ruler, MousePointer2 } from 'lucide-react'
import Brand from '@components/Brand'
import ThemeToggle from '@components/ThemeToggle'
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

function FeatureCard({ feature, index }) {
  const reduceMotion = useReducedMotion()
  return (
    <motion.article className="feature-card" initial={reduceMotion ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.3, delay: (index % 3) * 0.05 }}>
      <h3>{feature.title}</h3>
      <p>{feature.description}</p>
    </motion.article>
  )
}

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

export default function Landing() {
  const navigate = useNavigate()
  const enterGuest = () => {
    window.localStorage.setItem('roometry_guest_mode', 'true')
    navigate('/dashboard')
  }

  return (
    <div className="landing-shell">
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
            <h1 className="hero-title" id="landing-hero-title">Draw your room.<br />Place the furniture.<br />See it in 3D.</h1>
            <p className="hero-description">Roometry is a floor planner that runs in your browser. Draw rooms to scale in 2D, arrange furniture, then switch to 3D to walk the layout.</p>
            <div className="hero-buttons">
              <button type="button" className="hero-button-primary" onClick={enterGuest}>Try without an account <ArrowRight size={18} aria-hidden="true" /></button>
              <Link to="/register" className="hero-button-secondary">Start Designing <ArrowUpRight size={17} aria-hidden="true" /></Link>
            </div>
            <p className="hero-note"><Check size={14} aria-hidden="true" /> No design experience needed. No installation.</p>
            <div className="hero-desktop-note"><Ruler size={16} aria-hidden="true" /><span>Explore here. Create on a desktop or laptop.</span></div>
          </div>
          <div className="hero-visual"><RoomPreview /></div>
        </section>

        <section className="landing-capabilities" aria-label="Ways to plan and save">
          <span><Map size={19} aria-hidden="true" /><strong>Plan in 2D</strong><span>Real measurements</span></span>
          <span><Cuboid size={19} aria-hidden="true" /><strong>Explore in 3D</strong><span>Orbit and first-person views</span></span>
          <span><Download size={19} aria-hidden="true" /><strong>Keep your plans</strong><span>SVG and PNG exports</span></span>
          <span><MousePointer2 size={19} aria-hidden="true" /><strong>Start as a guest</strong><span>No sign-up needed</span></span>
        </section>

        <section className="workflow-section" id="how-it-works" aria-labelledby="workflow-title">
          <div className="landing-section-heading">
            <h2 id="workflow-title">How it works</h2>
            <p>Three steps from an empty page to a room you can walk through.</p>
          </div>
          <div className="workflow-grid">
            <article className="workflow-step">
              <div className="workflow-drawing"><PlanDrawing /></div>
              <div className="workflow-step-copy"><span className="workflow-step-number">01</span><div><h3>Draw the room</h3><p>Draw rooms to size or import a floor plan image. Adjust the dimensions until they match your space.</p></div></div>
            </article>
            <article className="workflow-step">
              <div className="workflow-drawing"><PlaceDrawing /></div>
              <div className="workflow-step-copy"><span className="workflow-step-number">02</span><div><h3>Arrange the furniture</h3><p>Drag pieces into place, resize and rotate them, and pick materials for walls and floors.</p></div></div>
            </article>
            <article className="workflow-step">
              <div className="workflow-drawing"><ExploreDrawing /></div>
              <div className="workflow-step-copy"><span className="workflow-step-number">03</span><div><h3>Walk through in 3D</h3><p>Orbit the room or step inside it, check the sunlight, save your project, and export a 2D plan.</p></div></div>
            </article>
          </div>
        </section>

        <section className="feature-section" aria-labelledby="features-title">
          <div className="landing-section-heading"><h2 id="features-title">What Roometry does</h2><p>A 2D planner and a 3D view of the same room, with no design software to learn.</p></div>
          <div className="features-grid">{features.map((feature, index) => <FeatureCard key={feature.title} feature={feature} index={index} />)}</div>
        </section>

        <section className="final-cta">
          <div><h2>Plan a room in your browser</h2><p>Try the tools as a guest, or create an account to save projects to the cloud. Guest projects stay in this browser.</p></div>
          <div className="final-cta-actions">
            <Link to="/register" className="final-cta-button-primary">Create account <ArrowUpRight size={18} aria-hidden="true" /></Link>
            <button type="button" className="final-cta-button-secondary" onClick={enterGuest}>Try Demo <ArrowRight size={18} aria-hidden="true" /></button>
            <span>Best on a desktop or laptop screen.</span>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-footer-content"><div><Link to="/" className="landing-footer-logo" aria-label="Roometry home"><Brand /></Link><p>A browser floor planner for homes, studies and small offices.</p></div><nav className="landing-footer-links" aria-label="Footer navigation"><Link to="/" className="landing-footer-link">Home</Link><Link to="/dashboard" className="landing-footer-link">Dashboard</Link><Link to="/login" className="landing-footer-link">Sign in</Link><Link to="/register" className="landing-footer-link">Create account</Link></nav></div>
        <div className="landing-footer-bottom"><p>© {new Date().getFullYear()} Roometry</p><p>2D floor plans and 3D walkthroughs in the browser.</p></div>
      </footer>
    </div>
  )
}
