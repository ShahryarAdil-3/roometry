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
      '--page-bg': '#F8F6F1',
      '--page-text': '#262521',
      '--text-secondary': '#504C45',
      '--text-muted': '#635E56',
      '--text-accent': '#2E5366',
      '--text-success': '#3E6B52',
      '--primary': '#33596C',
      '--primary-hover': '#244454',
      '--primary-light': '#E9F0F2',
      '--primary-dark': '#244454',
      '--primary-subtle': '#DBE6EA',
      '--action-bg': '#2F5467',
      '--action-hover': '#22414F',
      '--surface-bg': '#FFFFFF',
      '--surface-soft-bg': '#F1EEE6',
      '--surface-border': '#E2DDD2',
      '--divider': '#EAE5DC',
      '--error-bg': '#FBEDE9',
      '--error-border': '#D9A79B',
      '--error-text': '#8A3A2E',
      '--focus-ring': '#2F5467',
      '--canvas-bg': '#F3F0EA',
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
      '--page-bg': '#1A1F26',
      '--page-text': '#E9EDF2',
      '--text-secondary': '#C4CDD8',
      '--text-muted': '#A6B2C0',
      '--text-accent': '#A8CBDE',
      '--text-success': '#9AC9B0',
      '--primary': '#8FB5CA',
      '--primary-hover': '#A9CBDE',
      '--primary-light': '#253342',
      '--primary-dark': '#A9CBDE',
      '--primary-subtle': '#2E4052',
      '--action-bg': '#37627A',
      '--action-hover': '#2E5469',
      '--surface-bg': '#222933',
      '--surface-soft-bg': '#1E242D',
      '--surface-border': '#3A4553',
      '--divider': '#2D3642',
      '--error-bg': '#34262C',
      '--error-border': '#7A4D58',
      '--error-text': '#F2B8C0',
      '--focus-ring': '#9FC3D2',
      '--canvas-bg': '#141920',
    },
    checks: [
      ['--page-text', '--page-bg'], ['--page-text', '--surface-bg'], ['--page-text', '--surface-soft-bg'], ['--page-text', '--primary-light'],
      ['--text-secondary', '--page-bg'], ['--text-secondary', '--surface-bg'], ['--text-secondary', '--surface-soft-bg'], ['--text-secondary', '--primary-light'],
      ['--text-muted', '--page-bg'], ['--text-muted', '--surface-bg'], ['--text-muted', '--surface-soft-bg'], ['--text-muted', '--primary-light'],
      ['--text-accent', '--page-bg'], ['--text-accent', '--surface-bg'], ['--text-accent', '--surface-soft-bg'], ['--text-accent', '--primary-light'],
      ['--text-success', '--page-bg'], ['--text-success', '--surface-bg'], ['--text-success', '--surface-soft-bg'],
      ['#FFFFFF', '--action-bg'], ['#FFFFFF', '--action-hover'],
      ['--error-text', '--error-bg'], ['--error-text', '--surface-bg'],
    ],
    ui: [
      ['focus ring on page', '--focus-ring', '--page-bg', 3],
      ['focus ring on surface', '--focus-ring', '--surface-bg', 3],
      ['surface-border vs surface (UI)', '--surface-border', '--surface-bg', 1.15],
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
