// WCAG contrast verifier for the Roometry light/dark token sets.
const hex = (h) => {
  const v = h.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
}
const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const lum = (h) => {
  const [r, g, b] = hex(h).map(lin)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

const themes = {
  light: {
    tokens: {
      '--page-bg': '#F4F1EA',
      '--page-text': '#2A2926',
      '--text-secondary': '#56524A',
      '--text-muted': '#66615A',
      '--text-accent': '#2E5366',
      '--text-success': '#3E6B52',
      '--primary': '#33596C',
      '--primary-hover': '#244454',
      '--primary-light': '#E3EAEC',
      '--primary-dark': '#244454',
      '--primary-subtle': '#D7E3E7',
      '--action-bg': '#2F5467',
      '--action-hover': '#22414F',
      '--surface-bg': '#FCFBF8',
      '--surface-soft-bg': '#EAE5DB',
      '--surface-border': '#DAD3C6',
      '--divider': '#E2DCD1',
      '--error-bg': '#FBEDE9',
      '--error-border': '#D9A79B',
      '--error-text': '#8A3A2E',
      '--focus-ring': '#2F5467',
      '--canvas-bg': '#ECE8E0',
    },
    checks: [
      ['--page-text', '--page-bg'], ['--page-text', '--surface-bg'], ['--page-text', '--surface-soft-bg'],
      ['--text-secondary', '--page-bg'], ['--text-secondary', '--surface-bg'], ['--text-secondary', '--surface-soft-bg'],
      ['--text-muted', '--page-bg'], ['--text-muted', '--surface-bg'], ['--text-muted', '--surface-soft-bg'], ['--text-muted', '--primary-light'],
      ['--text-accent', '--page-bg'], ['--text-accent', '--surface-bg'], ['--text-accent', '--surface-soft-bg'], ['--text-accent', '--primary-light'],
      ['--text-success', '--page-bg'], ['--text-success', '--surface-bg'],
      ['#FFFFFF', '--action-bg'], ['#FFFFFF', '--action-hover'],
      ['--action-bg', '--page-bg'], ['--action-bg', '--surface-bg'], ['--action-bg', '--surface-soft-bg'],
      ['--error-text', '--error-bg'],
    ],
    ui: [
      ['focus ring on page', '--focus-ring', '--page-bg', 3],
      ['focus ring on surface', '--focus-ring', '--surface-bg', 3],
      ['surface-border vs surface (UI)', '--surface-border', '--surface-bg', 1.15],
    ],
  },
  dark: {
    tokens: {
      '--page-bg': '#22211E',
      '--page-text': '#EFEBE3',
      '--text-secondary': '#C6C0B4',
      '--text-muted': '#A9A296',
      '--text-accent': '#A9C7D4',
      '--text-success': '#9CC4A9',
      '--primary': '#7FA8BA',
      '--primary-hover': '#9FC3D2',
      '--primary-light': '#2C3A40',
      '--primary-dark': '#A9C7D4',
      '--primary-subtle': '#32444C',
      '--action-bg': '#3E6C80',
      '--action-hover': '#31576A',
      '--surface-bg': '#2C2A26',
      '--surface-soft-bg': '#262420',
      '--surface-border': '#46423B',
      '--divider': '#3A3731',
      '--error-bg': '#3A2A27',
      '--error-border': '#7A4A42',
      '--error-text': '#F0B4A8',
      '--focus-ring': '#9FC3D2',
      '--canvas-bg': '#1D1C19',
    },
    checks: [
      ['--page-text', '--page-bg'], ['--page-text', '--surface-bg'], ['--page-text', '--surface-soft-bg'], ['--page-text', '--primary-light'],
      ['--text-secondary', '--page-bg'], ['--text-secondary', '--surface-bg'], ['--text-secondary', '--surface-soft-bg'], ['--text-secondary', '--primary-light'],
      ['--text-muted', '--page-bg'], ['--text-muted', '--surface-bg'], ['--text-muted', '--surface-soft-bg'], ['--text-muted', '--primary-light'],
      ['--text-accent', '--page-bg'], ['--text-accent', '--surface-bg'], ['--text-accent', '--primary-light'],
      ['--text-success', '--page-bg'], ['--text-success', '--surface-bg'],
      ['#FFFFFF', '--action-bg'], ['#FFFFFF', '--action-hover'],
      ['--error-text', '--error-bg'], ['--error-text', '--surface-bg'],
    ],
    ui: [
      ['focus ring on page', '--focus-ring', '--page-bg', 3],
      ['focus ring on surface', '--focus-ring', '--surface-bg', 3],
    ],
  },
}

let failures = 0
for (const [name, theme] of Object.entries(themes)) {
  console.log(`\n=== ${name} ===`)
  const t = theme.tokens
  for (const [fg, bg] of theme.checks) {
    const f = fg.startsWith('#') ? fg : t[fg]
    const b = bg.startsWith('#') ? bg : t[bg]
    const r = ratio(f, b)
    const pass = r >= 4.5
    if (!pass) failures++
    console.log(`${pass ? 'PASS' : 'FAIL'} ${r.toFixed(2).padStart(5)}  ${fg} on ${bg}  (${f} / ${b})`)
  }
  for (const [label, fg, bg, min] of theme.ui) {
    const r = ratio(t[fg], t[bg])
    const pass = r >= min
    if (!pass) failures++
    console.log(`${pass ? 'PASS' : 'FAIL'} ${r.toFixed(2).padStart(5)}  ${label} (min ${min})`)
  }
}
console.log(`\n${failures === 0 ? 'ALL CONTRAST CHECKS PASS' : `${failures} FAILURES`}`)
process.exit(failures === 0 ? 0 : 1)
