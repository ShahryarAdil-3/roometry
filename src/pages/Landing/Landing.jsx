import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Cuboid, Map, Wand2, Undo2, Download, LayoutDashboard, MousePointer2 } from 'lucide-react'
import ThemeToggle from '@components/ThemeToggle'
import './Landing.css'

// A quiet entrance as content scrolls into view. Renders a plain wrapper when
// the visitor prefers reduced motion, so nothing moves or animates at all.
const Reveal = ({ children, className, delay = 0 }) => {
  const reduceMotion = useReducedMotion()

  if (reduceMotion) {
    return <div className={className}>{children}</div>
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.45, delay, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

const PreviewCard = ({ title, description, icon: Icon, delay = 0 }) => {
  return (
    <Reveal className="preview-card-reveal" delay={delay}>
      <div className="preview-card">
        <Link
          to="/register"
          className="preview-card-link"
          aria-label={`Create a free account to try ${title}`}
        >
          <div className="preview-card-content">
            <div className="preview-card-icon">
              {React.createElement(Icon, { size: 28, 'aria-hidden': true })}
            </div>
            <h3 className="preview-card-title">{title}</h3>
            <p className="preview-card-description">{description}</p>
            <div className="preview-card-arrow" aria-hidden="true">
              <ArrowRight size={18} />
            </div>
          </div>
        </Link>
      </div>
    </Reveal>
  )
}

const FeatureSection = ({ children, title, subtitle }) => {
  return (
    <section className="feature-section">
      <Reveal className="feature-header">
        <p className="feature-subtitle">{subtitle}</p>
        <h2 className="feature-title">{title}</h2>
      </Reveal>
      {children}
    </section>
  )
}

// Opacity only, so the CSS hover lift stays in charge of the card's transform.
const FeatureCard = ({ icon: Icon, title, description, delay = 0 }) => {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      className="feature-card"
      initial={reduceMotion ? false : { opacity: 0 }}
      whileInView={reduceMotion ? undefined : { opacity: 1 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ duration: 0.45, delay: reduceMotion ? 0 : delay, ease: 'easeOut' }}
    >
      <div className="feature-card-icon-wrapper">
        {React.createElement(Icon, { size: 24, 'aria-hidden': true })}
      </div>
      <div className="feature-card-content">
        <h3 className="feature-card-title">{title}</h3>
        <p className="feature-card-description">{description}</p>
      </div>
    </motion.div>
  )
}

// One finite entrance; the plan itself stays still and readable.
const HeroSection = () => {
  const reduceMotion = useReducedMotion()

  return (
    <section className="hero-section" aria-labelledby="landing-hero-title">
      <motion.div
        className="hero-content"
        initial={reduceMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.4 }}
      >
        <p className="hero-badge">2D planning · 3D exploration</p>
        <h1 className="hero-title" id="landing-hero-title">
          Design Spaces
          <br />
          <span className="hero-title-accent">That Feel Real</span>
        </h1>
        <p className="hero-description">
          Draw a floor plan, arrange furniture, and explore your room in 3D
          — before moving a thing.
        </p>
        <div className="hero-buttons">
          <Link to="/register" className="hero-button-primary">
            <span>Start Designing</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <Link to="/dashboard" className="hero-button-secondary">
            <LayoutDashboard size={16} aria-hidden="true" />
            <span>My Projects</span>
          </Link>
        </div>
        <p className="hero-note">Made for planning on desktop. No installation needed.</p>
        <div className="hero-features">
          {['Measured floor plans', 'Interactive 3D', 'SVG / PNG export'].map((feature) => (
            <span key={feature} className="hero-feature-item">{feature}</span>
          ))}
        </div>
      </motion.div>

      <figure className="hero-visual">
        <div className="hero-plan-heading">
          <span>Layout study</span>
          <span>8 × 6 m</span>
        </div>
        <svg
          className="hero-plan"
          viewBox="0 0 480 380"
          role="img"
          aria-labelledby="landing-plan-title"
          aria-describedby="landing-plan-description"
          focusable="false"
        >
          <title id="landing-plan-title">Illustrative floor plan with three furnished spaces</title>
          <desc id="landing-plan-description">
            An 8 by 6 metre layout study: living and dining space, 4 by 6 metres;
            bedroom, 4 by 3 metres; and kitchen, 4 by 3 metres.
            Door swings connect the spaces. This is an illustration, not an app screenshot.
          </desc>
          <g className="plan-room-fill">
            <rect x="64" y="60" width="190" height="285" />
            <rect x="254" y="60" width="190" height="142.5" />
            <rect x="254" y="202.5" width="190" height="142.5" />
          </g>
          <g className="plan-dimensions">
            <path d="M64 47V24 M444 47V24 M64 34H192 M316 34H444 M59 39l10-10 M439 39l10-10 M50 60H24 M50 345H24 M34 60V156 M34 246V345 M29 65l10-10 M29 350l10-10" />
          </g>
          <g className="plan-labels">
            <text x="254" y="41">8.0 m</text>
            <text x="34" y="202" transform="rotate(-90 34 202)">6.0 m</text>
          </g>
          <g className="plan-furniture">
            {/* Living / dining: table, chairs, sofa and coffee table. */}
            <rect x="132" y="89" width="62" height="63" rx="12" />
            <path d="M143 89V80H183V89 M143 152V161H183V152 M132 102H123V139H132 M194 102H203V139H194" />
            <rect x="83" y="188" width="66" height="48" rx="5" />
            <path d="M91 236V196H141V236 M116 196V227 M83 227H149" />
            <rect x="169" y="196" width="45" height="32" rx="12" />
            {/* Bedroom: bed, pillows and bedside tables. */}
            <rect x="313" y="76" width="100" height="77" rx="3" />
            <rect x="320" y="83" width="36" height="19" rx="3" />
            <rect x="370" y="83" width="36" height="19" rx="3" />
            <path d="M313 111H413 M301 78H285V98H301 M428 78H437V98H428" />
            {/* Kitchen: counter, sink and hob. */}
            <path d="M306 214H432V258H409V237H306Z" />
            <rect x="316" y="219" width="30" height="12" rx="3" />
            <circle cx="369" cy="223" r="5" />
            <circle cx="389" cy="223" r="5" />
          </g>
          <g className="plan-walls">
            <path d="M190 345H64V60H444V345H232 M254 60V151 M254 191V232 M254 272V345 M254 202.5H444" />
          </g>
          <g className="plan-windows">
            <path d="M98 60H208 M325 60H404 M64 255V306 M444 276V318" />
          </g>
          <g className="plan-doors">
            <path d="M254 151H294 A40 40 0 0 1 254 191 M254 232H294 A40 40 0 0 1 254 272 M190 345V303 A42 42 0 0 1 232 345" />
          </g>
          <g className="plan-labels">
            <text x="159" y="272">Living / dining</text>
            <text x="159" y="297" className="plan-measurement">4.0 × 6.0 m</text>
            <text x="349" y="173">Bedroom</text>
            <text x="349" y="196" className="plan-measurement">4.0 × 3.0 m</text>
            <text x="349" y="287">Kitchen</text>
            <text x="349" y="312" className="plan-measurement">4.0 × 3.0 m</text>
          </g>
        </svg>
        <figcaption>Illustration of a layout idea — not an app screenshot.</figcaption>
      </figure>
    </section>
  )
}

// A compact summary of the available formats and ways to start.
const StatsSection = () => {
  const stats = [
    { number: '2D + 3D', label: 'Plan and explore' },
    { number: 'SVG / PNG', label: '2D plan exports' },
    { number: 'Guest', label: 'No sign-up needed' },
    { number: 'Cloud', label: 'Save when signed in' },
  ]

  return (
    <section className="stats-section" aria-label="Ways to plan and save">
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <Reveal key={stat.label} className="stat-item-reveal" delay={index * 0.08}>
            <div className="stat-item">
              <div className="stat-number">{stat.number}</div>
              <p className="stat-label">{stat.label}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

// Workflow section
const WorkflowSection = () => {
  const workflowSteps = [
    {
      step: '01',
      title: 'Plan in 2D',
      description: 'Create precise floor plans with exact measurements and snapping tools',
      icon: Map
    },
    {
      step: '02',
      title: 'Add Furniture',
      description: 'Place realistic 3D furniture with accurate dimensions and materials',
      icon: Cuboid
    },
    {
      step: '03',
      title: 'Experience in 3D',
      description: 'Walk through your design with immersive first-person view',
      icon: Wand2
    },
    {
      step: '04',
      title: 'Save & Export',
      description: 'Save your project, then export 2D plans as SVG or PNG files',
      icon: Download
    }
  ]

  return (
    <FeatureSection
      title="Simple, Powerful Workflow"
      subtitle="From concept to reality"
    >
      <div className="workflow-grid">
        {workflowSteps.map((step, index) => {
          const Icon = step.icon
          return (
            <Reveal key={step.step} className="workflow-step-reveal" delay={index * 0.08}>
              <div className="workflow-step">
                <div className="workflow-step-number">{step.step}</div>
                <div className="workflow-step-icon">
                  <Icon size={24} aria-hidden="true" />
                </div>
                <h3 className="workflow-step-title">{step.title}</h3>
                <p className="workflow-step-description">{step.description}</p>
              </div>
            </Reveal>
          )
        })}
      </div>
    </FeatureSection>
  )
}

// Final CTA section
const FinalCTA = () => {
  const navigate = useNavigate()

  return (
    <section className="final-cta">
      <Reveal className="final-cta-content">
        <h2 className="final-cta-title">Ready to Design?</h2>
        <p className="final-cta-description">
          Create an account for cloud saving, or try the tools as a guest.
          Guest projects stay in this browser.
        </p>
        <div className="final-cta-buttons">
          <Link to="/register" className="final-cta-button-primary">
            <span>Get Started Free</span>
            <ArrowRight size={16} />
          </Link>
          <button
            type="button"
            className="final-cta-button-secondary"
            onClick={() => {
              window.localStorage.setItem('roometry_guest_mode', 'true')
              navigate('/dashboard', { replace: true })
            }}
          >
            <MousePointer2 size={16} />
            <span>Try Demo</span>
          </button>
        </div>
        <p className="final-cta-note">Try Demo opens your guest project dashboard. No account required.</p>
      </Reveal>
    </section>
  )
}

// Main Landing component
function Landing() {
  return (
    <div className="landing-shell">
      {/* Header */}
      <header className="landing-header">
        <Link to="/" className="landing-logo">
          <span className="landing-logo-icon">
            <Cuboid size={20} />
          </span>
          <span className="landing-logo-text">ROOMETRY</span>
        </Link>

        <nav className="landing-nav" aria-label="Main navigation">
          <ThemeToggle showLabel={false} />
          <Link to="/login" className="landing-nav-link">
            Sign In
          </Link>
          <Link to="/register" className="landing-nav-button">
            Get Started
          </Link>
        </nav>
      </header>

      <main id="main-content" tabIndex={-1}>
      {/* Hero Section */}
      <HeroSection />

      {/* Stats Section */}
      <StatsSection />

      {/* Preview Cards */}
      <section className="preview-section">
        <h2 className="sr-only">Ways to start</h2>
        <div className="preview-container">
          <PreviewCard
            title="2D Floor Planner"
            description="Precision planning with grid snapping and exact measurements"
            icon={Map}
            delay={0}
          />
          <PreviewCard
            title="3D Visualizer"
            description="Immersive walkthroughs with real-world scale and lighting"
            icon={Wand2}
            delay={0.08}
          />
          <PreviewCard
            title="Furniture Library"
            description="Six built-in furniture types, a bundled sample, and your own GLB uploads"
            icon={Cuboid}
            delay={0.16}
          />
        </div>
      </section>

      {/* Features Section */}
      <FeatureSection
        title="Make room for your ideas"
        subtitle="Tools for your next layout"
      >
        <div className="features-grid">
          <FeatureCard
            icon={Map}
            title="Precise 2D Planning"
            description="Draw rooms with dimensions and grid snapping to work out your layout"
            delay={0}
          />
          <FeatureCard
            icon={Cuboid}
            title="Furniture That Fits"
            description="Place, resize, and rotate furniture to explore different arrangements"
            delay={0.06}
          />
          <FeatureCard
            icon={Wand2}
            title="Explore in 3D"
            description="See your plan in 3D and walk through it with first-person controls"
            delay={0.12}
          />
          <FeatureCard
            icon={Undo2}
            title="Room to Experiment"
            description="Undo and redo edits during your current session as you try out ideas"
            delay={0}
          />
          <FeatureCard
            icon={LayoutDashboard}
            title="Your Project Space"
            description="Guest projects stay in this browser. Sign in to save projects to the cloud."
            delay={0.06}
          />
          <FeatureCard
            icon={Download}
            title="Take Your Plan With You"
            description="Export your 2D plans as SVG or PNG files for reference outside Roometry"
            delay={0.12}
          />
        </div>
      </FeatureSection>

      {/* Workflow Section */}
      <WorkflowSection />

      {/* Final CTA */}
      <FinalCTA />
      </main>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="landing-footer-content">
          <Link to="/" className="landing-footer-logo">
            <Cuboid size={20} />
            <span>ROOMETRY</span>
          </Link>
          <p className="landing-footer-text">
            Design beautiful spaces with precision and creativity.
          </p>
          <div className="landing-footer-links">
            <Link to="/" className="landing-footer-link">Home</Link>
            <Link to="/dashboard" className="landing-footer-link">Dashboard</Link>
            <Link to="/login" className="landing-footer-link">Sign In</Link>
            <Link to="/register" className="landing-footer-link">Sign Up</Link>
          </div>
        </div>
        <div className="landing-footer-bottom">
          <p>© {new Date().getFullYear()} Roometry. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}

export default Landing