export default function Brand({ compact = false, className = '' }) {
  return (
    <span className={`roometry-brand ${className}`}>
      <img className="roometry-brand-mark" src="/favicon.svg" width="40" height="40" alt="" aria-hidden="true" />
      {!compact && <span className="roometry-brand-name">Roometry<span className="roometry-brand-dot">.</span></span>}
    </span>
  )
}
