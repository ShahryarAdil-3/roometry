import { motion, useReducedMotion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Check, Cuboid, Map, Undo2, Download, LayoutDashboard, Ruler, Sofa, MousePointer2 } from 'lucide-react'
import Brand from '@components/Brand'
import ThemeToggle from '@components/ThemeToggle'
import RoomPreview from './RoomPreview'
import './Landing.css'

const features = [
  { icon: Map, title: 'Start with your space', description: 'Draw a floor plan with real measurements, or import a plan image and refine the rooms.' },
  { icon: Sofa, title: 'Find the right fit', description: 'Place, resize, and rotate six built-in furniture types. Explore a bundled sample or your own GLB uploads.' },
  { icon: Cuboid, title: 'See the bigger picture', description: 'Switch to 3D to explore your layout, try materials, and study how sunlight enters your rooms.' },
  { icon: Undo2, title: 'Change your mind freely', description: 'Undo and redo edits during your current session. Experiment without starting from scratch.' },
  { icon: LayoutDashboard, title: 'Pick up where you left off', description: 'Guest projects stay in this browser. Sign in to save your projects to the cloud.' },
  { icon: Download, title: 'Take your ideas with you', description: 'Export your 2D plans as SVG or PNG files to share or keep for reference.' },
]

function FeatureCard({ feature, index }) {
  const reduceMotion = useReducedMotion()
  const Icon = feature.icon
  return (
    <motion.article className="feature-card" initial={reduceMotion ? false : { opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.35, delay: (index % 3) * 0.06 }}>
      <span className="feature-card-icon-wrapper"><Icon size={22} aria-hidden="true" /></span>
      <h3>{feature.title}</h3>
      <p>{feature.description}</p>
    </motion.article>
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
          <Link to="/login" className="landing-nav-link">Sign In</Link>
          <Link to="/register" className="landing-nav-button">Get Started <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </nav>
      </header>
      <main id="main-content" tabIndex={-1}>
        <section className="hero-section" aria-labelledby="landing-hero-title">
          <div className="hero-content">
            <p className="hero-badge"><span aria-hidden="true" /> A home for your ideas</p>
            <h1 className="hero-title" id="landing-hero-title">Your space.<br />Your imagination.<br /><em>Your room to create.</em></h1>
            <p className="hero-description">From “what if” to “this feels right.” Plan your room, find a place for everything, and see it come together in 3D.</p>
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
          <span><Cuboid size={19} aria-hidden="true" /><strong>Explore in 3D</strong><span>A new perspective</span></span>
          <span><Download size={19} aria-hidden="true" /><strong>Keep your plans</strong><span>SVG / PNG exports</span></span>
          <span><MousePointer2 size={19} aria-hidden="true" /><strong>Start as a guest</strong><span>No sign-up needed</span></span>
        </section>

        <section className="workflow-section" id="how-it-works" aria-labelledby="workflow-title">
          <div className="landing-section-heading">
            <div><p className="section-eyebrow">A clear path from idea to room</p><h2 id="workflow-title">Less guesswork.<br /><em>More possibilities.</em></h2></div>
            <p>You don’t need to learn complicated design software. Start with a simple plan and build from there.</p>
          </div>
          <div className="workflow-grid">
            <article className="workflow-step">
              <div className="workflow-drawing plan-drawing" aria-hidden="true"><div className="mini-plan"><span className="mini-plan-room">Living room</span><span className="mini-plan-bed" /><span className="mini-plan-sofa" /><span className="mini-plan-table" /><span className="mini-plan-dimension">5.0 m</span></div></div>
              <div className="workflow-step-copy"><span className="workflow-step-number">01</span><div><h3>Make a little room.</h3><p>Draw rooms to size or import a floor plan. Adjust the dimensions until they match your space.</p></div></div>
            </article>
            <article className="workflow-step">
              <div className="workflow-drawing furnish-drawing" aria-hidden="true"><span className="furnish-tile"><Sofa size={50} strokeWidth={1} /><span>Sofa</span></span><span className="furnish-tile"><Ruler size={40} strokeWidth={1} /><span>Right-sized</span></span><span className="furnish-cursor"><MousePointer2 size={22} /></span></div>
              <div className="workflow-step-copy"><span className="workflow-step-number">02</span><div><h3>Put your ideas in place.</h3><p>Arrange furniture, choose materials, and try a different layout. There’s room to experiment.</p></div></div>
            </article>
            <article className="workflow-step">
              <div className="workflow-drawing explore-drawing" aria-hidden="true"><div className="explore-orbit"><Cuboid size={70} strokeWidth={0.8} /></div><span className="explore-label">A new point of view</span></div>
              <div className="workflow-step-copy"><span className="workflow-step-number">03</span><div><h3>Step back. See it in 3D.</h3><p>Look around your room, save your project, and export a 2D plan when you’re ready.</p></div></div>
            </article>
          </div>
        </section>

        <section className="feature-section" aria-labelledby="features-title">
          <div className="landing-section-heading"><div><p className="section-eyebrow">Thoughtful tools. Familiar controls.</p><h2 id="features-title">Everything in its place.</h2></div><p>Simple when you’re getting started.<br />Precise when you want to go further.</p></div>
          <div className="features-grid">{features.map((feature, index) => <FeatureCard key={feature.title} feature={feature} index={index} />)}</div>
        </section>

        <section className="final-cta">
          <div><p className="section-eyebrow">Your next idea starts here</p><h2>A room you haven’t<br /><em>imagined. Yet.</em></h2><p>Try the tools as a guest, or create an account for cloud saving. Guest projects stay in this browser.</p></div>
          <div className="final-cta-actions">
            <Link to="/register" className="final-cta-button-primary">Get Started Free <ArrowUpRight size={18} aria-hidden="true" /></Link>
            <button type="button" className="final-cta-button-secondary" onClick={enterGuest}>Try Demo <ArrowRight size={18} aria-hidden="true" /></button>
            <span>Best enjoyed on a bigger screen.</span>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-footer-content"><div><Link to="/" className="landing-footer-logo" aria-label="Roometry home"><Brand /></Link><p>Room for a better idea.</p></div><nav className="landing-footer-links" aria-label="Footer navigation"><Link to="/" className="landing-footer-link">Home</Link><Link to="/dashboard" className="landing-footer-link">Dashboard</Link><Link to="/login" className="landing-footer-link">Sign In</Link><Link to="/register" className="landing-footer-link">Sign Up</Link></nav></div>
        <div className="landing-footer-bottom"><p>© {new Date().getFullYear()} Roometry</p><p>Made for the spaces we call our own.</p></div>
      </footer>
    </div>
  )
}
