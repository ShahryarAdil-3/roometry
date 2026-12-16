# Changelog

## Local PBR materials, furniture catalog and lighting mode (2026-12-17)

### What changed
- **Local PBR material library.** Removed arbitrary URL/CDN texture imports; only local `/materials/` and `/textures/` sources are accepted. Bundled 28 CC0 material sets (7 wood, 4 brick, 4 concrete, 3 plaster, 4 stone, 4 tile, 2 wallpaper) under `public/materials/`, each with a 128 px thumbnail, 512 px albedo, roughness and OpenGL normal maps. The catalog and picker load on demand; full maps load only for materials in use. Added `materialId`, `textureScale` (0.05–20) and `textureRotation` to room surfaces, with physical metre-based UVs, per-surface repeat/rotation and polygon-room UVs in both the 2D plan and 3D scene. License records and provenance live in `public/materials/licenses.json`.
- **Upgraded furniture catalog.** Replaced the old catalog with 19 local PBR GLB models (sofas, chairs, tables, bed, cabinets, desk, shelves and 5 fixture types), normalized to centered unit bounds with physical placement dimensions, catalog yaw metadata and shadow casting. Models, thumbnails and metadata are loaded lazily from `public/furniture/`; the new searchable picker shows category, thumbnail, name and metadata. Provenance and licenses are in `public/furniture/licenses.json` (CC0-1.0 and CC-BY-4.0; 12 sources/authors including Poly Haven, ambientCG, Khronos samples, Wayfair and independent CC0/CC-BY creators).
- **Opt-in lighting showpiece.** Added ceiling pendant, floor lamp, table lamp and wall sconce fixtures with warm/cool temperature (2200–6500 K), 0–200 intensity and per-fixture on/off. Lighting mode removes studio fill lights, uses the extended Sunlight study for day/night sun direction and colour even when the study is disabled, lets daylight pass through real wall/window openings (invisible polygon roof blockers, shadow-casting walls, no glass shadows), and lights rooms only from placed fixtures plus daylight. Added placement mount heights (floor/ceiling/surface/wall snap), exposure and ACES/AgX/Neutral tone mapping, time-of-day controls and presets. The renderer (`LightingRig.jsx`) is dynamically imported only when lighting is enabled, caps direct fixtures at 8 and shadowed fixtures at 3, and reports readiness/budget status in the DOM.
- **Persistence and undo.** Lighting settings, material IDs/scales/rotations, catalog IDs and fixture light settings survive save/reload, project snapshots, hydration and undo/redo; storage version remains 12.

### Decisions and provenance
- All textures and models are bundled locally with no runtime CDN dependency. Material maps are downsampled 1K sources (albedo JPEG q86, roughness and OpenGL normal 8-bit PNG, 128 px thumbnail q82); no displacement maps shipped. Furniture models retain their source licences; the floor lamp is an original procedural model. Attribution/source metadata is recorded per asset in the two `licenses.json` files.
- Material URLs are restricted to local paths at sanitisation boundaries (`materialLibrary.js`, `textureUrl.js`) so imported projects cannot fetch remote textures.
- Fixture UI intensity is mapped to physical candela with a gain of 2.2 after visual QA; sun and fixture shadow casters share a bounded budget to protect performance.
- Visual QA (ignored `screenshots/qa-materials-picker-2026-12-17.png`, `qa-furniture-picker-2026-12-17.png`, `qa-lighting-evening-2026-12-17.png`, `qa-lighting-night-2026-12-17.png`) caught and fixed clipped picker cards (grid rows/button sizing), 11 px picker metadata raised to 12 px, and overly dim fixture light gain.

### Tests and verification
- Added 19 regression tests across `tests/local-materials.spec.ts`, `tests/local-materials-render.spec.ts`, `tests/local-furniture.spec.ts`, `tests/catalog-pickers.spec.ts`, `tests/lighting-mode.spec.ts` and `tests/lighting-renderer.spec.ts`. The full 219-test Playwright suite passed after the final CSS/lighting tuning in 9.5 minutes (exit 0); an intermediate rerun hit one transient `tests/editor.spec.ts` click timeout, which passed 3/3 in isolation and in the final full rerun.
- `npm run check` passed: bundle budgets `127.3 KiB` gzip initial JavaScript across two files (limit 150 KiB), entry `124.1 kB` gzip (limit 300 kB), editor `37.8 kB` gzip (limit 270 kB); contrast audit passed; Lighthouse mobile median **96** (97/96/96; LCP 2560 ms, TBT 79 ms, CLS 0, Speed Index 1527 ms) and desktop median **88** (89/88/87; LCP 375 ms, TBT 276 ms, CLS 0, Speed Index 279 ms), above the mobile ≥80 gate. Raw evidence: `screenshots/performance/check-2026-12-16T19-48-14-708Z/` (mobile script transfer ~128.2 KiB, desktop ~363.9 KiB).
- Commits on `main`: `e07dc55` (materials/UVs), `204a6cc` (furniture/pickers/lighting controls), `28ef7ec` (lazy lighting renderer), followed by this documentation commit.

### Modern Web Guidance
- **`optimize-image-priority`**: Picker thumbnails are small fixed 160×120 images marked `loading="lazy"` and `decoding="async"` so off-screen catalog images are not requested at all until the list is scrolled near them ("The `loading=lazy` attribute prevents images from being downloaded at all when sufficiently off-screen").

## Landing performance incident (2026-12-16)

### Root cause
- The deployed landing reproduced the regression at a mobile median of 47.
  Account/dashboard modules and Firebase initialized from the public entry;
  the supposedly lazy procedural 3D scene mounted immediately. Baseline mobile
  main-thread work was about 3 seconds, with large entry/renderer long tasks.
- A remote CSS `@import` added a sequential Google Fonts request chain. Account
  and editor-only styles also shipped on the landing's critical CSS path.
- The landing requests no GLB or texture files: the editor's sample model was
  not the cause and was left unchanged. The preview uses procedural geometry.
- The first optimization pass cut script transfer but still scored 57 mobile:
  a 75%-visible preview started 3D while partly below the fold. Waiting until the
  room fits in view fixes that startup cost without removing the preview or
  using audit detection, request blocking or an arbitrary delay.

### Changes
- Lazy account/dashboard/editor routes; the editor auth/guest guard lives in
  `EditorRoute.jsx`, preserving login destinations and project route identity.
  The public entry no longer initializes Firebase.
- Lightweight `framer-motion/m` components under strict `LazyMotion` with
  `domAnimation`; hero entrances, pointer tilt, pinned story crossfades, scroll
  progress, cards, dialogs and reduced-motion behavior remain intact.
- Preview waits for full-stage visibility (95% of a shorter viewport), page
  load and idle time. Resize observers recalculate visibility; camera and
  finish controls wait until the actual scene controls mount. Static illustration,
  no-WebGL/download-error fallback, keyboard controls and reset remain.
- Self-hosted Latin WOFF2 Archivo/Bitter/Plex fonts with OFL licenses, swap and
  just the two critical font preloads; editor CSS travels with the editor.
- `check:performance`: three mobile-default then three desktop-preset cold
  production audits, median threshold 80, self-managed preview, raw JSON and
  summary evidence. It records timing, hardware, metrics, JavaScript and
  opportunities. Node warning output does not count as a failed server launch.
  Redirected origin/path/query audits are rejected; real HTTP redirect regression
  tests first reproduced false 100 scores, then passed with the target guard.
- Manifest-based 150 KiB initial static-JS budget, shared imports counted once,
  dynamic imports excluded, incomplete manifests rejected; old per-chunk limits
  retained. `npm run check` now includes bundle, contrast and Lighthouse gates.
- Regression tests cover public-service isolation, offscreen/partly visible and
  resized mobile previews, delayed camera readiness, self-hosted fonts and the
  aggregate static-import budget.

### Measurements
Three cold runs per mode, mobile first, then desktop; medians. Lighthouse 13.8.0,
Headless Chrome 159, Node 26.7.0, Intel i5-1245U / 12 logical CPUs / 15.7 GiB RAM.
Mobile default simulation: 4x CPU, 150 ms RTT, 1638.4 Kbps, 412x823. Desktop preset:
1x CPU, 40 ms RTT, 10240 Kbps, 1350x940. Builds/tests were not run concurrently
with audits.

| Production target | Performance | LCP ms | TBT ms | CLS | Speed Index ms | Script transfer KiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Local before, mobile | 59 | 3013 | 1619 | 0.000695 | 4153 | 642.9 |
| Local after, mobile | 97 | 2561 | 79 | 0 | 884 | 128.1 |
| Local before, desktop | 93 | 861 | 178 | 0.000234 | 1148 | 507.9 |
| Local after, desktop | 88 | 825 | 288 | 0 | 359 | 364.6 |
| Deployed before, mobile | 47 | 5451 | 1411 | 0 | 4468 | 522.1 |
| Deployed after, mobile | 98 | 2290 | 78 | 0 | 2147 | 132.3 |
| Deployed before, desktop | 88 | 1231 | 222 | 0.000234 | 1399 | 522.1 |
| Deployed after, desktop | 90 | 670 | 265 | 0 | 674 | 374.7 |

- Evidence directories under ignored `screenshots/performance/`:
  `before-local-2026-12-16T17-19-12-617Z`,
  `before-deployed-2026-12-16T17-23-30-884Z`,
  `check-2026-12-16T18-16-18-090Z` (earlier full production control, 96/88),
  `after-deployed-2026-12-16T18-23-51-112Z` (public deployment after),
  `docs-check-2026-12-16T18-29-49-361Z` (final full production checkpoint).
  Final local score samples: mobile 97/97/97; desktop 88/87/88. Live score
  samples: mobile 97/98/98; desktop 90/87/90. Live audit fetch times span
  18:23:54–18:24:42 UTC; final local fetch times span 18:29:52–18:30:38 UTC.
  Only README/changelog changed after the implementation checkpoint; no source
  or test changes followed the 200-test pass.
- Implementation commit `8b8a375` was pushed normally on `main`. The existing
  Vercel auto-deploy reached the public alias before the after audits; HTML
  contains the two font preloads and entry `/assets/index-D4Aa2fQI.js`.
- Live after decoded JavaScript: 407145 bytes mobile, 1308238 bytes desktop.
  Total transfer: 245710 bytes mobile, 493830 bytes desktop. These differ from
  the compressed script-transfer column, which includes all scripts requested
  during each audit, not only the initial entry graph.
- Before: unused JavaScript, long tasks/script execution and render-blocking
  font/CSS requests were the biggest opportunities. Local after mobile: about
  58 KiB unused JS and 150 ms render-blocking CSS remain. Live after mobile:
  about 60 KiB unused JS (300 ms estimated savings) and 150 ms render-blocking
  CSS. Live desktop: about 167 KiB unused JS (120 ms estimated savings), script
  execution and long tasks (250–300 ms). Desktop still pays for visible 3D
  geometry/renderer startup; its local score is lower than baseline, despite
  faster visual completion, while deployed desktop improved from 88 to 90.
  No animations were removed to manufacture a score.
- Lint, typecheck, production build, aggregate/chunk bundle budgets and all
  light/dark token contrast checks pass. Initial graph: 127.3 KiB gzip across
  two files (limit 150 KiB). Vite's lazy renderer >500 kB raw warning and Node's
  module.register deprecation warning remain; neither was suppressed.
- Final complete Playwright run: **200/200 passed in 7.7 minutes**, no retries or
  skipped tests. The suite covers preview interaction/failure/resize/readiness,
  motion and reduced motion, keyboard, contrast, routes, editor, model import,
  save/conflict/recovery flows and both performance-check regression fixtures.
- Existing tests now scroll deferred previews into view, wait for lazy account
  headings, save the imported-model project before reload, and wait through
  0.01 ms reduced-motion hover transitions before asserting zero animations.
  Existing rendering, persistence, contrast and motion assertions remain.
- Manual visual QA/screenshots were attempted but blocked by the in-app browser's
  unavailable visible surface (`NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`). Structural
  inspection worked; manual visual verification is not claimed. Headless browser
  interactions and responsive checks pass in the full suite.

## Landing rebuild, interactive scroll story and slate-ink dark palette (2026-12-15)

### Why
- User direction: the previous landing copy and structure were no longer sacred.
  They asked for a modern, studio-grade interactive landing page built with
  Framer Motion and scroll interactions, without template tells, while keeping
  every claim true to the app. They also reported that the warm-charcoal dark
  theme read brown and too dark.
- Research into current high-craft landing patterns (motion.dev scroll docs and
  the MIT-licensed motion repository, three.js examples, scroll-driven CSS
  animation guides, Lenis/GSAP demos and studio portfolio indexes) gave a short
  list that fits a CAD/interior tool inside the existing bundle: pointer-reactive
  hero, sticky scrollytelling, scroll-driven progress, scroll-linked hairline
  rules and drafting-sheet figures. No third-party code, assets or copy were
  taken.

### Added
- Rebuilt `src/pages/Landing/Landing.jsx` and `Landing.css` around a new
  composition and copy: "Plan in 2D. Furnish it. See it in 3D." hero with masked
  line entrances, the real interactive 3D sample room and a closing CTA.
- Interactive hero: `RoomScene.jsx` gained `PointerDrift`, which eases the room
  toward the pointer; the hero sheet tilts in perspective with `rotateX/rotateY`
  springs and settles back when the pointer leaves. Both are disabled under
  reduced motion.
- Pinned scroll story (`story-track` / `story-pin`): Import the floor plan,
  Correct the rooms and Step into 3D as three hand-drawn drafting-sheet SVG
  sheets (importer controls, review rows with merge/remove chips, isometric 3D
  wireframe) that crossfade in place with an active chapter list and progress
  rule. Narrow screens and reduced motion stack the three sheets vertically.
- `StoryLayer` paints scroll-linked opacity and translate directly onto its node
  from the motion values: binding `opacity` through `style` made Framer Motion
  12.38 replace it with a native view-timeline WAAPI animation that overrode the
  computed value.
- Toolkit grid with six numbered capabilities (A-01 to A-06) and inline SVG
  figures; `.section-rule` hairlines draw with CSS `animation-timeline: view()`
  where supported.
- `tests/motion-system.spec.ts`: pinned story crossfade and progress, view
  timeline rules, hero pointer tilt and settle, plus updated reduced-motion
  assertions for the unpinned story.
- `scripts/evidence/motion-shots.mjs` rewritten to capture light and dark hero,
  full page, story steps 02/03, toolkit, CTA, mobile hero and full page, hero
  mid-entrance, reduced-motion full page, and dashboard stagger/dialog frames.

### Changed
- Dark theme swapped from warm charcoal to a neutral cool slate-ink set in
  `src/index.css`: page `#1a1f26`, surface `#222933` / `#1e242d`, borders
  `#3a4553`, text `#e9edf2` / `#c4cdd8` / `#a6b2c0`, accent `#8fb5ca`, action
  `#37627a` (hover `#2e5469`), canvas `#141920`, focus ring `#9fc3d2`. The
  light palette is unchanged.
- `tests/landing-presentation.spec.ts` now checks the new story and toolkit
  structure; `tests/pages.spec.ts` dark background literals follow the slate-ink
  tokens.
- Every landing claim stays within verified app behaviour: guest projects in
  this browser vs sign-in cloud save, six built-in furniture types, bundled
  sample, GLB uploads, undo/redo for the session, and SVG/PNG 2D export.

### Verification
- `scripts/contrast-check.mjs`: all light and dark pairs pass.
- `npm run check`: lint, typecheck and production build pass; entry 267.8 kB gzip
  (limit 300 kB), editor chunk 35.0 kB gzip (limit 270 kB).
- Playwright suite: 189 tests. The full run finished 188 passed with one timeout
  in `tests/crash-recovery.spec.ts` where the page reloaded mid-dialog; the spec
  passed 8/8 on reruns (2 isolated, 6 across three repeats). All landing,
  interactive-preview, UI-guideline, theme and motion-system tests passed.

## Motion system, light-first palette and theme default (2026-12-15)

### Why
- User feedback: the UI still felt basic, animations looked absent, the app read
  too dark, and template tells remained. Diagnosis in a real browser showed
  framer-motion was mounted and animating, but the previous "calm motion" slice
  had stripped most motion to short opacity fades (hero, workflow, capabilities
  and CTA had none; cards moved 8 px in 0.25 s), and `ThemeProvider` defaulted
  to the OS dark preference, so dark-OS machines always opened the dark set.
  Motion also went fully static whenever the OS reported reduced motion.

### Added
- `src/motion/tokens.js` — shared `EASE_OUT` curve and `revealOnScroll` helper;
  `src/hooks/useMediaQuery.js` for the pinned-workflow breakpoint.
- Landing scroll progress hairline driven by `useScroll` + `useSpring`.
- Hero line masks rising into view, staggered hero copy/notes, capabilities and
  feature-card reveals, and a two-column ruled feature grid.
- Sticky "How it works" workflow on ≥ 901 px: the three steps pin while
  scrolling, the active step takes full ink, the others dim, and a progress rule
  fills across the step copy.
- `tests/motion-system.spec.ts` — hero entrance sampling, scroll progress,
  pinned workflow active-step/progress, card entrance and hover, dialog
  entrance, and reduced-motion static checks for landing and dashboard.
- `scripts/evidence/motion-shots.mjs` — captures mid-animation screenshots
  (hero mid-entrance, pinned workflow, card stagger, dialog enter, reduced
  motion).

### Changed
- Light-first palette: page `#f8f6f1`, surface `#ffffff`, soft surface `#f1eee6`,
  borders `#e2ddd2` / `#d8d2c5`, blueprint-slate action `#2f5467` (hover
  `#22414f`), text `#262521` / `#504c45` / `#635e56`, lighter shadows across
  the board. Light is now the default regardless of OS preference; dark stays
  opt-in and keeps its warm-charcoal tokens.
- Dashboard cards rise 22 px in 0.5 s with a 55 ms stagger and lift −4 px on
  hover (framer `whileHover`/`whileTap`) and −1 px on press; thumbnail scales
  subtly. Dialogs enter with `y: 18, scale: 0.985` in 0.26 s and exit faster.
  Empty state, loading cards and the dashboard main column follow the same
  curve.
- Auth pages: card rises 20 px in 0.55 s, story copy slides in −14 px, error
  alerts rise 8 px; buttons nudge their arrow and press to 0.985.
- Editor: header slides down 12 px in 0.35 s, side-panel content eases 12 px
  with the shared curve, status toast rises 10 px, canvas area fades/rises
  8 px in 0.3 s; `panel-enter` keyframes simplified to a 12 px rise in 320 ms.
- Removed remaining AI-template cues: dead gradient/glass/animation utility
  classes in `index.css`, the `#22c55e` status colour in the floor-plan
  importer and room editor (now the muted success token `#3e6b52`), and fixed
  card-grid spacing.
- Hover-lift on cards moved from CSS `transform` to framer-motion `whileHover`,
  so it composes with inline transforms set by the entrance animation; CSS
  reduced-motion rules still force `transform: none`.

### Fixed
- Dashboard initial load no longer closes an open Create Project dialog and
  clears stale delete/edit targets only, so clicking "New Project" before the
  async guest/account load resolves keeps the dialog open (previously the load
  effect reset every modal, closing the dialog mid-entry).

### Verification
- `scripts/contrast-check.mjs`: all light and dark pairs pass.
- `npm run check`: lint, typecheck, production build pass; entry 266.6 kB gzip
  (limit 300 kB), editor chunk 35.0 kB gzip (limit 270 kB).
- Playwright suite: 187/187 pass, including the new motion-system spec and the
  updated light background assertion in `tests/pages.spec.ts`.

## UI/UX redesign — warm stone studio palette and plainer copy (2026-12-15)

### Changed
- Replaced the dark, high-contrast forest-and-copper styling with a light,
  warm "drawing set" direction: stone and paper neutrals (page `#f4f1ea`,
  surface `#fcfbf8`) and one working accent, blueprint slate (`#2f5467`).
  The dark theme is a warm charcoal "evening studio" (`#22211e` / `#2c2a26`) with
  lighter tonal variants rather than inverted colours. Focus ring `#2f5467`
  (light) / `#9fc3d2` (dark); muted green success and clay error tokens.
- Swapped Cormorant Garamond + Manrope for Bitter (slab display), Archivo
  (body and UI) and IBM Plex Mono (dimensions and badges).
- Removed the remaining AI-template tells: coloured italic accent words,
  all-caps tracked eyebrows, pill badges and decorative status dots, glass blur
  on modal overlays, springy scale/lift header animations, pulsing loaders and
  gradient washes. Motion is now opacity/short translate at 0.18–0.3 s and
  still follows `prefers-reduced-motion`.
- Rebuilt the landing page around real content: plain headline and copy,
  three line-drawing workflow steps, a ruled feature grid (no icon cards) and
  a two-action closing call to action that matches what the product does.
- Rewrote auth, dashboard and editor copy in plain language and aligned state
  and action names; every functional selector, route and behaviour is unchanged.
- Tokenised all page, editor, floor-plan overlay and dialog colours so both
  themes follow one semantic token set; updated floor-plan room colours and
  loader marks to the new palette.

### Added
- `scripts/contrast-check.mjs` verifies WCAG AA text, button and focus-ring
  contrast for both token sets.
- `scripts/evidence/redesign-shots.mjs` captures landing, login, dashboard and
  editor (2D/3D) screenshots in light and dark themes.

### Verification
- `scripts/contrast-check.mjs`: all light and dark pairs pass (lowest body
  pair 4.64:1; action buttons 8.12:1 light, 5.74:1 dark; focus rings 7.2:1+).
- Lint, TypeScript, production build and bundle budgets pass (entry 262.4 kB
  gzip / 300 kB limit, editor 35.0 kB gzip / 270 kB limit).
- Playwright suite: 182/182 pass; `tests/pages.spec.ts` and
  `tests/ui-guidelines.spec.ts` updated for the new theme literals and
  `tests/editor.spec.ts` for the new sign-in heading.

## UI/UX redesign — interactive room workspace (2026-12-08)

### Changed
- Rebuilt the landing page around an independent furnished 3D room with finish,
  lighting and accessible camera controls, plus a static fallback when unavailable.
- Replaced the placeholder brand and favicon with a shared isometric room mark.
- Applied a forest-and-sage light/dark palette across public pages and the editor.
- Clarified guest versus cloud storage, account language, dashboard starting
  points, project metadata and creation guidance without changing persistence.
- Grouped editor actions, clarified 2D/3D switching, and added view-specific help
  while preserving Simple/All tools, saving, conflicts and recovery behavior.
- Raised the initial 3D overview above the walls and hid ceilings in overview
  modes, while keeping them in first-person view, so the interior is visible.
- Added regression coverage for the interactive demo, fallback, keyboard controls,
  responsive layouts, account flow and editor guidance.

### Verification
- Lint, TypeScript, production build and bundle budgets passed.
- All 182 Playwright tests passed; desktop/mobile layouts and 3D interactions
  were also checked in isolated browsers.
- Live Firebase test-account round trips remain unverified in this environment.

## v0.9.0 "Solid Ground" — M16: trustworthy saving, recovery, performance budget (2026-12-07)

### Added: a new project is protected from its first change
- Autosave no longer waits for a project to exist. The first edit of an
  untitled guest or signed-in project creates the record and updates the URL
  with the new id, so closing the tab a second later still keeps the work. An
  empty editor creates nothing until something changes, and the header's
  Dashboard button still saves before leaving.
- The header's save pill now tells the truth at every step: Saving…, Saved just
  now / Saved 2 min ago / Saved at 14:32, Unsaved changes, Offline — will save
  when you reconnect, Save failed with a Retry save button, and Changed in
  another tab. Reconnecting finishes the save automatically without a click.

### Added: two-tab conflict safety
- Every cloud save compares the stored snapshot with the copy the editor
  loaded. When another tab or device saved first, the write is refused instead
  of overwriting silently, and a dialog offers Keep mine (force the overwrite),
  Save as a copy (a new project named "… (copy)") or Use the other copy
  (replace the open design with what was stored). The stored document is never
  touched until the user chooses.
- The comparison uses the round-tripped snapshot content, not wall-clock
  timestamps, so it behaves the same against the Firestore offline cache and a
  live server. Guest projects keep their existing last-write-wins behaviour.

### Added: crash safety net
- Unsaved edits are mirrored to an IndexedDB draft half a second after each
  change (`utils/draftRecovery.js`). If the tab closes before autosave runs,
  reopening the project offers Restore unsaved work: Restore my work brings the
  draft back and saves it through the normal autosave path; Discard keeps the
  last saved version. Drafts are cleared after a successful save and when they
  belong to another account, guest session or project, and identical drafts are
  dropped on sight.

### Added: performance budget in CI
- `scripts/check-bundle.mjs` fails when the entry bundle exceeds 300 kB gzip or
  the editor chunk exceeds 270 kB gzip, and `npm run check` now runs lint,
  type-check, production build and that budget in one command. Three.js stays
  in the on-demand `Canvas3D` chunk and is not budgeted.

### Improved: accessibility loose ends
- Canvas overlay tools and the floor-map view toggles grew from 36 to 44 px.
- Furniture can be placed with Enter or Space and rotated with Q/E from the
  keyboard in 3D; the HUD lists the keys.
- Dark-theme `:focus-visible` rings now use the lighter accent
  (`#d99a68`) instead of the brown light-theme ring.
- Editor panels, the header and the canvas shell skip entrance animation when
  `prefers-reduced-motion` is set (`data-reduced-motion` on the shell).

### Changed
- `package.json` version is `0.9.0`; README gains "Supported browsers" and
  documents the save states, conflict choices, recovery prompt, bundle budget
  and the new `npm run check` command. The stale "autosave only runs for
  existing projects" limitation is removed.
- The editor test suite's "Saved" assertions now accept the relative-time
  labels (`/^Saved/`).

### Verification
- `npm run check` passes: lint and `tsc --noEmit` are clean, the production
  build succeeds, and the budget reports 265.1 kB gzip entry and 130.5 kB gzip
  editor chunk against 300 / 270 kB limits.
- The full Playwright suite passes 168/168 (9.6 min), including the new
  `save-states.spec.ts` (badge wording, offline deferral and reconnect, failed
  save + retry), `cloud-conflicts.spec.ts` (stale baseline rejected and left
  intact, unchanged baseline saves, real Firestore SDK offline cache),
  `save-conflicts.spec.ts` (Keep mine / Save as a copy / Use the other copy) and
  `crash-recovery.spec.ts` (restore and discard after a closed tab), plus the
  accessibility additions in `ui-guidelines.spec.ts`.
- Signed-in cloud saving is still verified against the SDK's offline cache
  only. A live Firestore emulator or test-account round trip could not run in
  this environment (no Java/Firebase CLI or test project), so that remains the
  next verification step.

## M15 — inclusive UI pass: contrast, touch targets, headings, skip link (2026-12-04)

### Fixed: body text that failed WCAG AA contrast
- The shared text tokens (`--text-secondary`, `--text-muted`, `--text-accent`,
  `--text-success`, `--text-label`) were lightened for style but measured
  between 2.6:1 and 3.9:1 on linen backgrounds. Every page inherits those
  tokens, so headings, hints and status text were hard to read for low-vision
  users. The tokens now use darker, warmer values in light mode and lighter
  values in dark mode (all at least 4.5:1 on their actual surfaces).
- Primary-coloured text (66 declarations across the dashboard, editor,
  floor-map and theme-overrides sheets) now uses `--text-accent` instead of the
  decorative brand orange, which was ~3:1 on white.
- The "Import" project badge switched from translucent blue under white text
  to a solid `#2f5f9e` (6.5:1), and the editor's dirty-save status darkened.
- The app's loading fallback text darkened from `#8a7260` (4.3:1) to
  `#6a5645`.

### Fixed: supporting text below 12 px
- Status pills, metric chips, canvas toolbar labels and help/shortcut captions
  were 10–11 px. All supporting text is now at least 12 px (0.75 rem), so it
  stays legible on small laptop screens and after OS text scaling.

### Fixed: controls that were hard to hit
- Landing navigation, logo, footer links, auth mobile-home button, dashboard
  search/primary/secondary buttons, quick actions, project-card actions, modal
  close buttons and both size sliders now have 44×44 px hit areas. Range inputs
  keep a 6 px visible track inside a 44 px row with 20 px thumbs.
- The editor's help button, sidebar toggle, onboarding close, menu/action/mode
  buttons, help tabs, help close/done buttons, status-bar close and narrow-mode
  back button are 44 px; side-panel fields, selects and buttons have a 44 px
  minimum height; canvas header and floating viewport toggles are 36 px.

### Fixed: page structure for screen readers
- Every page now has exactly one `h1`: the landing hero, "Guest workspace" or
  the welcome line on the dashboard, the auth card title, the project name in
  the editor, and the narrow-window notice. Card and section headings are `h2`,
  and help/shortcut group titles are `h3`; no page skips a level.
- `PageTransition` no longer wraps pages in `<main>`; each page supplies its own
  `<main id="main-content" tabIndex={-1}>`, and a visible-on-focus "Skip to main
  content" link at the top of the app jumps keyboard users past navigation.
- `index.html` gains a descriptive title ("Roometry — Simple 2D & 3D Room
  Planner"), meta description, Open Graph title/description and theme colour.

### UX details for first-time and non-technical users
- The dashboard offers one named create action ("New Project") plus one plain
  "Exit guest mode" button; guest wording no longer says "Exit".
- The landing preview section has a screen-reader heading, and the auth story
  panel no longer pretends to be a page heading.
- The theme toggle and other icon-only controls keep explicit accessible names.

### Tests
- New `tests/ui-guidelines.spec.ts` (13 tests) audits every page in light and
  dark themes: text contrast (alpha-composited), 12 px minimum text, a single
  `h1` with ordered headings, no horizontal overflow, 44 px targets on the
  public/auth/dashboard/editor controls, the document title/description/lang,
  the guest copy rules and the skip link. The audit waits for finite entrance
  animations so fades and scales don't skew measurements.
- Lint, `tsc --noEmit`, the production build and all 152 Playwright tests pass.

## M14 — accurate plan import, landing motion, first-run help (2026-12-04)

### Fixed: imported plans lost every room behind hollow walls
- A floor plan drawn in the usual CAD style uses two outlines per wall, so
  each wall is a hollow ring. The importer treated a compact hollow ring as a
  possible furniture block, then let its bounding box dominate the plan
  bounds. On the 1200×750 multi-room template the whole plan collapsed to one
  detected space.
- Plan bounds now come only from hollow structures (wall rings and window
  bands). A solid title banner or filled furniture block no longer stretches
  the outline or shifts the plan's centre; when no hollow structure exists the
  bounds fall back to every closed region.
- Furniture classification now requires a solid fill of at least 30% of the
  bounding box, alongside the existing area, compactness and aspect-ratio
  checks. Hollow wall rings and long thin dividers stay walls, while beds and
  cabinets are still separated from the plan.
- The same template now yields four rooms plus the open living area with no
  warnings. `tests/floor-plan-template.spec.ts` renders that layout and pins
  the inner room outline, an empty furniture list and the banner-independent
  plan bounds.

### Fixed: landing sections animate on arrival again
- M13 removed the landing page's scroll reveals and hover lift to keep reduced
  motion strict, which left the page looking static on first load. Sections and
  cards now fade and rise in once per page view, and preview, feature and
  workflow cards lift with a shadow on hover.
- All motion goes through framer-motion's `useReducedMotion`: with reduced
  motion enabled nothing animates, and CSS disables the hover lift, so the
  motion and contrast tests at 320/390/768/1440 px stay green.

### Added: guidance for a non-technical first run
- The header help button and `?` open one Help dialog with two tabs: **Basics**
  (six plain-language steps covering drawing a room, doors and windows,
  furniture, 3D, saving and importing a photo) and **Keyboard shortcuts**. The
  dialog traps focus, closes on Escape and returns focus to the help button.
- New projects show a dismissible "New to Roometry?" card with the first three
  steps. **Show me how** opens Help, **Got it** hides the card, and the choice
  is remembered in this browser.
- The sidebar now starts in **Simple** mode with Workspace and Rooms only.
  **More tools: doors, windows, room shape** reveals the advanced sections and
  switches the sidebar to **All tools**; the mode is remembered.
- Create-project and workspace labels now explain themselves: room size in
  metres, grid size affecting only the on-screen view, and friendly project
  names such as "Living room". The old shortcut-only modal was replaced by the
  single Help dialog.
- `tests/help-system.spec.ts` covers the first-run card, both Help tabs, the
  `?` shortcut and focus return, the Simple/All tools switch and the create
  dialog hints.

## QA pass — audit verification and auth contrast (2026-12-03)

### Fixed: sign-in and registration buttons meet WCAG AA contrast
- The submit buttons on `/login` and `/register` were still painted with the
  legacy brand brown (`#c07a45`) under white text by an older unlayered rule in
  `pages/Auth/Auth.css`, which overrode the intended dark-green button styling.
  Measured contrast was 3.44:1, below the 4.5:1 normal-text minimum. The rule
  now uses the intended `#1e4636` background with `#f3efe7` text (9.2:1), and a
  darker green on hover.
- `tests/auth-accessibility.spec.ts` measures the computed colours of both
  submit buttons in light and dark themes, before and during hover, and fails
  below 4.5:1.

### Verified: external audit claims
- Re-checked the ten reported issues against this branch. The audit predates
  the M13 reliability overhaul (for example it cites `src/services/projects.js`,
  which does not exist); nine claims were already fixed by M13 with regression
  coverage. The only remaining defect was the auth button contrast above.
  `npm audit` reports 0 vulnerabilities. Live Firebase writes remain covered by
  the offline Firestore SDK harness rather than a credentialed project.

## M13 — reliability overhaul: project integrity, polygon editing, worker import (2026-12-03)

### Fixed: project data survived opening, renaming and switching projects
- Opening a project now replaces the whole scene snapshot instead of merging
  into whatever the previous project left behind. `utils/projectSnapshot.js`
  encodes and decodes every field (rooms, walls, materials, model library,
  camera, sun and metric settings) with type checks on load, so a malformed or
  outdated document leaves the current design untouched instead of
  half-applying. Guest saves moved to `utils/projectStorage.js`, which reads
  the latest bytes on every mutation and throws on corrupt storage or quota
  failures rather than silently reporting "no projects".
- Cloud writes go through `saveProjectSnapshot` in `firebase/projects.js`:
  saves require an authenticated uid, loading checks `data.uid` against the
  signed-in user, documents over a 900 KiB safe limit fail before any I/O with
  a message that keeps the edits intact, and updates use a whole-map replace so
  removed texture URLs and library entries do not come back. Renaming only
  touches metadata and cannot overwrite a newer scene.

### Added: editable polygon rooms
- Room outlines are now stored as vertex polygons. The 2D planner draws any
  simple outline (including L-shapes and notches), adds and deletes corners,
  drags corners with live guides, and refuses moves that would make the outline
  cross itself. Area, perimeter, furniture clamping and overlap checks use the
  real outline through `utils/roomGeometry.ts`; doors and windows attach to
  polygon edges via `utils/roomOpenings.ts`, and the 3D room builds its walls
  along those edges. Legacy rectangular rooms migrate to four-vertex polygons
  without changing their geometry.
- Start-to-finish agreement between views: furniture yaw in the 2D plan, the
  3D room and the exported SVG/PNG now share one rotation convention, wall
  panels split at door and window edges in 3D, and first-person placement
  validates the rotated footprint against the polygon, not a bounding box.

### Added: cancellable floor-plan import
- Pixel analysis moved into a module Web Worker
  (`utils/floorPlanAnalysis.worker.js`) with transferable pixel data.
  `analyseFloorPlanAsync` rejects with `AbortError` when the dialog closes,
  goes Back, uploads a new image or unmounts, terminates the worker and clears
  its handlers, and produces output identical to the synchronous analyser. The
  dialog paints a loading state and disables Next while analysis runs;
  corrections survive cancellation and worker errors.

### Improved: accessibility and honest presentation
- Dashboard project cards are real buttons with separate named Open, Rename
  and Delete actions instead of a focusable div wrapping nested buttons;
  previews draw concave outlines instead of bounding rectangles.
- Every modal (delete, export, import, shortcuts) moves focus inside, traps
  Tab, restores focus on close and closes on Escape through
  `hooks/useDialogFocus.js`. The editor's collapse control reports
  `aria-expanded`/`aria-controls`, and a collapsed panel keeps a 44 px rail so
  the expand control stays reachable. Status toasts are polite live regions.
- The landing page states what the product does (desktop planning, guest mode,
  local image analysis), uses one finite entrance animation that respects
  `prefers-reduced-motion`, and drops decorative bouncing.
- Dependencies: `@grpc/grpc-js` is pinned to 1.13.6 for
  `@firebase/firestore`, `cross-spawn` and `websocket-driver` are updated, and
  `npm audit --omit=dev` reports no vulnerabilities.

### Verification
- `npm run lint`, `npm run typecheck` and `npm run build` are clean; the full
  Playwright suite passes 128/128, covering snapshot round-trips against the
  real Firestore SDK, storage corruption and quota errors, polygon editing and
  migration, export/3D rotation agreement, worker cancellation and error
  paths, and dialog keyboard behaviour. The editor was checked at 1440×1000 in
  light theme, expanded and collapsed, and the landing and dashboard in dark
  theme with no console errors.

### Known limitations
- Merging two imported rooms still produces a rectangle, and polygon corner
  editing works on corners, not edge midpoints (a midpoint can be inserted,
  then dragged).
- The editor entry bundle grows to about 871 kB raw / 273 kB gzip; route
  splitting covers the editor and 3D chunks, but landing, auth and dashboard
  are still imported eagerly. No dedicated bundle budget is enforced yet.

## M12 — design metrics: live area, wall length and cost estimate (2026-12-03)

### Added: per-room metrics from real outlines
- `utils/designMetrics.js` measures each room exactly as drawn: floor area and
  wall length come from the polygon utilities, so L-shaped and other custom
  outlines are counted correctly rather than as bounding boxes. A room's cost
  is `area × floor rate + wall length × wall rate`; `sumRoomMetrics` rolls the
  rooms up, and `formatMoney` keeps thousands separators while attaching short
  symbols directly ("£9,270") and longer codes with a space ("USD 9,270").
- The scene store gains `designMetrics` (`currency`, `floorRate`, `wallRate`)
  with clamped, rounded sanitising (rates 0–100,000, rounded to 2 decimals;
  currency trimmed to 4 characters). It persists in schema v12, defaults to
  £120/m² and £85/m, and `setDesignMetrics` never records undo history because
  rates are a view preference, not document content.

### Added: Design metrics sidebar section
- A new **Design metrics** section appears in both Planner and Visual Tools:
  floor and wall rate fields, a currency field, and a per-room table of name,
  area, wall length and estimate, followed by a total row with the summed area,
  wall length and cost. It recomputes on every store change, so it updates live
  as rooms are resized, moved, renamed or duplicated. With no rooms it shows a
  short empty-state note instead of an empty table.
- The section uses tabular figures for the number columns and reuses the
  existing surface, border and primary tokens, so it matches the sidebar in
  light and dark themes.

### Verification
- New Playwright tests check the metrics maths for rectangles and L-shapes
  (area, perimeter, cost, free rates, money formatting), store clamping and
  persistence outside undo history, and an end-to-end pass that opens the
  section, reads the per-room row and total, changes the floor rate and
  currency, widens the room and watches every figure update. `npm run lint`,
  `npm run typecheck` and `npm run build` are clean; the full suite passes
  47/47. The section was checked in light and dark themes.

## M11 — sunlight study: solar position, sun-driven shadows, time sweep (2026-12-03)

### Added: sun placement from date, time and latitude
- `utils/sunPosition.js` implements the NOAA solar approximation: day of the
  year, equation of time, declination, hour angle, then elevation and azimuth
  (clockwise from north, matching the plan's north = -Z convention). It also
  exposes a scene-space light vector (+X east, +Y up, -Z north), an intensity
  curve that reaches zero at the horizon, a warmth value and a warm-to-neutral
  colour, and a clock formatter. Times are local solar time, so no longitude or
  time-zone input is needed.
- The scene store gains `sunlight` (`enabled`, `latitude`, `date`,
  `timeMinutes`, `animate`) with clamped, date-validated sanitising. It is
  persisted in schema v12 and defaults off, so existing projects keep their
  current studio lighting until the study is switched on. `setSunlight` edits
  never record undo history — animation writes to it several times per second.

### Added: sun light and sidebar controls
- A `SunLight` component inside the 3D canvas replaces the key and fill
  directionals while the study is on: position from the sun vector, intensity
  and colour from the elevation, and a shadow frustum sized to the whole plan.
  The hemisphere and ambient lights dim after sunset. Turning the study off
  restores the original lights unchanged.
- **Visual Tools → Sunlight study** adds an enable toggle, date picker, time
  slider (15-minute steps), latitude slider and an animate toggle that advances
  the day in about 32 seconds. A status line reports sun altitude and azimuth,
  or warns that the sun is below the horizon. The 3D stage exposes
  `data-sunlight`, `data-sun-elevation` and `data-sun-time` for tests.
- Checkbox accents now use the primary token, and toggle rows keep their
  checkbox and label on one line (the generic sidebar `label` rule was
  overriding the flex row).

### Verification
- New Playwright tests cover the solar maths (June and December noon, morning
  azimuth, midnight below the horizon, unit light vector, clock formatting),
  store clamping/persistence outside undo history, and an end-to-end pass that
  enables the study in 3D, changes the date and time, confirms the below-horizon
  message and watches the animated sweep advance. `npm run lint`,
  `npm run typecheck` and `npm run build` are clean; the full suite passes
  44/44.

## M10 — corner editing: touch targets, keyboard access, room-shape summary (2026-12-03)

### Changed: corner handles are usable, not just visible
- Every corner handle and midpoint add-dot sits on an invisible 18–22 px
  hit circle, so grabbing a corner no longer demands pixel-perfect pointing
  while the visible dots stay 5 px and the plan stays legible. Hover, focus
  and active states use the existing primary tokens, and the transitions are
  disabled under `prefers-reduced-motion`.
- Corner handles are real focusable buttons: focusing one selects it, Enter or
  Space re-selects it, and Delete removes it. The aria-label appends
  `, selected` so screen readers know which corner is active, and the canvas
  toolbar's reshape button now uses a four-corner glyph instead of a pencil.

### Added: room-shape summary in the sidebar
- A new **Room shape** section shows a scaled SVG preview of the outline with
  each corner marked, whether the room is a "Rectangle" or a "Custom outline",
  and its corner count. **Reset to rectangle** is disabled with an explanatory
  title while the room already is one.

### Fixed: plan labels on concave rooms
- The floor-plan correction screen anchors each room label at an interior point
  (`findInteriorPoint`) instead of the bounding-box centre, so labels no longer
  fall into an L-shaped room's missing quarter, and the label is clamped to the
  canvas edges.

### Verification
- `npm run lint`, `npm run typecheck` and `npm run build` are clean. The full
  Playwright suite passes 41/41, including a new keyboard test that focuses a
  corner, checks the selected state and aria-label, and deletes it with the
  Delete key. The editor, sidebar summary and import correction screen were
  checked in light and dark themes.

## M9 — floor-plan importer emits polygon outlines (2026-12-03)

### Added: detection traces the real room outline
- `floorPlanAnalyser` now traces the outer boundary of each free-space region
  (`traceRegionOutline`): grid-aligned boundary edges are chained, the largest
  ring wins (holes are ignored), and Douglas-Peucker simplification turns the
  pixel staircase into a straight-edged polygon. Rectangles come out as four
  corners; L-shaped rooms and alcoves keep their inner corners.
- `analyseFloorPlan` returns vertex lists in original-image pixels, and
  `roomsToMetres` converts them to metres, deriving each room's `x/z/width/depth`
  from the outline's bounding box. Rooms without a usable outline fall back to
  the old rectangle, so detection never loses a room.
- The correction screen draws the polygon outline (fill and dashed border) and
  uses point-in-polygon for hit testing, so clicking a notch no longer selects
  the room behind it. Moving translates the outline; resizing scales it around
  the room origin; merging two rooms drops their outlines and produces a
  rectangle as before.
- Dashboard import recentres the outline by the same offset as the room box, so
  imported polygon rooms stay inside the canvas.

### Fixed: detected furniture still acted as a wall
- **Root cause:** the furniture-exclusion step copied the wall mask
  (`new Uint8Array(closed)`) and only *re-set* non-furniture pixels to 1, so
  classified furniture pixels were never cleared. Bounding-box rooms hid the
  effect; tracing outlines exposed it as a notch cut into the room wherever a
  bed or text label sat. The mask now starts empty and is built only from wall
  pixels.
- Removing furniture properly exposed a second flaw: short horizontal wall
  stubs (for example a 100 x 10 px divider) satisfied the compactness checks and
  were deleted with the furniture, merging neighbouring rooms. Furniture must
  now also be roughly square (shorter side at least 30% of the longer side);
  long thin wall runs are kept.

### Verification
- New analyser tests cover a synthetic concave region (six corners, 232 px²
  area, reflex corner preserved), metres conversion with vertices, and the
  outline-aware move/resize/merge helpers. The import E2E now asserts the saved
  rooms carry four-or-more outline vertices that match their recentred boxes.
- `npm run lint` and `npm run typecheck` are clean; the import, correction,
  analyser and 3D multi-room specs all pass.
- Known limit: the correction screen still moves/resizes bounding boxes, so a
  polygon room cannot be reshaped there; use the 2D planner's corner editor
  after import for finer edits.

## M8 — polygon rooms: outline geometry, 3D rendering, corner editor (2026-12-03)

### Added: rooms are outlines, not axis-aligned boxes
- Every room now stores an ordered vertex list (`vertices`, plan metres) instead
  of only `x/z/width/depth`. Rectangles remain four-point vertex lists, so the
  common case behaves exactly as before. Concave outlines (L-shapes, alcoves,
  angled walls) work end to end.
- Schema version 11 adds `vertices` and migrates older projects on load: a v10
  rectangle becomes its four corners, and its dimensions are derived from the
  outline afterwards. Saved projects keep opening (older versions migrate up).
- `src/utils/roomGeometry.ts` gains the shared polygon maths: signed area,
  perimeter, bounds, normalisation (dedupe without dropping draggable collinear
  corners), simplification, self-intersection tests, point-in-polygon,
  overlap-with-shared-edge tolerance, footprint containment and a binary-search
  clamp so dragged furniture stops at the real outline rather than the bounding
  box. Point-in-polygon treats the boundary as inside, matching wall-clamping
  expectations.
- `updateRoom` validates vertex patches: duplicate/collinear cleanup is allowed,
  but a patch that crosses itself is rejected with the message "Room shape
  cannot cross itself. Adjust the corner you moved." and the room is left
  untouched. Moving and resizing a room now translate/scale its vertices too,
  and furniture positions travel with them.

### Added: 3D floor, ceiling and walls follow the outline
- The 3D room builds its floor and ceiling from a `THREE.Shape` of the outline
  and draws one wall panel per edge, with outward normals derived from the
  polygon winding. Rectangular rooms keep the previous wall construction.
- Doors and windows still choose their wall from the legacy wall name plus
  offset; openings without an explicit edge index are projected onto the
  closest matching polygon edge in both the 3D scene and the 2D plan, so
  existing openings render on the right wall after a room becomes concave.
- Furniture containment uses the polygon: a chair whose centre is inside the
  bounding box but outside a concave notch is rejected, and dragging clamps to
  the furthest point along the drag direction where the whole rotated footprint
  still fits.

### Added: edit corners directly on the 2D plan
- The canvas toolbar has a new **Edit room corners** toggle (disabled until a
  room is selected). With it on, the selected room shows round corner handles
  and small add-points at each edge midpoint. Dragging a corner snaps to the
  grid and is rejected live if it would make the outline cross itself; Delete
  removes the selected corner (when at least three remain); clicking an edge
  midpoint inserts a corner you can then drag in or out. Escape leaves vertex
  editing.
- A **Room shape** section in the planner sidebar reports the corner count and
  whether the outline is still a rectangle, with **Reset to rectangle** to
  restore an axis-aligned box. To avoid conflicting gestures, resize handles
  are hidden while corner editing is active.
- Rectangular rooms keep their previous door and window drawing code path; only
  non-rectangular outlines use the generic per-edge swinging-door and window
  renderer.

### Verification
- `npm run lint`, `npm run typecheck` and `npm run build` are clean (the build
  still reports the existing >500 kB chunk warning).
- Full Playwright suite: 38/38 passing, including eight polygon geometry/store
  tests, two new corner-editor tests (add/drag/delete/reset and self-crossing
  rejection) and the 3D multi-room import test. The 3D test now sets a 90 s
  timeout like the other WebGL specs; its earlier 30 s failure was suite
  runtime, not a logic error.
- Not included yet: the importer still emits rectangular rooms (polygon
  outlines are the next milestone), and door/window placement still targets
  walls by compass name rather than by edge index.

## M7 — planner ergonomics: connecting rooms, openings, solid walls (2026-11-30)

### Fixed: dragging a room into a neighbour no longer throws "Action blocked"
- `moveRoom` rejected any position that overlapped another room and surfaced the
  rejection through a modal dialog. Dragging two rooms together therefore popped
  a blocking "Room overlaps with …" window mid-gesture. The planner now resolves
  the drag instead: if the exact target overlaps, it keeps the axis that is free
  (horizontal or vertical, whichever lands closer to the pointer), so the room
  slides along the neighbour and settles flush against it. Only a fully boxed-in
  room stays put. Move rejections no longer set a message at all.
- The blocking `ConstraintModal` is gone. Constraint messages from resizing,
  canvas changes or drawing overlaps now appear as a dismissible toast over the
  canvas (light and dark), while the sidebar banner and footnote keep showing
  them. The furniture `window.alert` popups and the dead "select a room" alert
  were removed for the same reason.

### Fixed: door and window controls only moved openings one way
- **Root cause:** every numeric input was controlled with
  `onChange={Number(e.target.value)}`. Typing "-" makes a number input report an
  empty value, `Number('')` is 0, and React immediately re-rendered the field as
  "0" — so a negative offset (or origin) could never be typed. Offset therefore
  only ever increased to the right. A new `NumberField` keeps a text draft while
  the field is focused, commits valid numbers live and restores the stored value
  on blur, so negative and partial values are typeable everywhere it is used:
  door/window offset, width, height and sill, room origins, room dimensions and
  wall thickness, snap step, and the 3D furniture transform fields.
- Each door and window now has a **Start / Centre / End** row that places the
  opening flush with either end of its wall (Start = negative extreme, End =
  positive extreme). Presets apply immediately when an opening already exists on
  the wall and seed the Offset field otherwise. The Doors section explains that
  offset is measured from the wall centre, and switching walls re-seeds the form
  from the door already on that wall.

### Fixed: windows could not be deleted directly
- The Remove button only appeared after clicking Edit on a window. Every door and
  window row now carries its own Remove button (the row buttons are grouped so
  the list stays readable), and deleting the window being edited clears its form.

### Added: real wall thickness in 3D
- 3D walls were single-sided planes, so they disappeared edge-on and looked like
  paper. Wall pieces are now boxes extruded from the room boundary inward using
  the room's `wallThickness` (clamped to 6–40 cm, 12 cm default). Door and window
  openings are still cut through by `buildWallPieces`, window glazing and frames
  sit mid-wall, and the small inset that prevents z-fighting between flush
  neighbours is preserved. The sidebar label is now "Wall Thickness (m)" instead
  of "(2D only)".

### Verification
- New `tests/planner-ux.spec.ts`: negative door offsets commit through the
  signed field; Start/End snap to ±1.5 m on a 4 m wall; per-row delete clears the
  door and window lists; dragging room A 5 px into room B ends with A flush at
  B's edge, no constraint message and no dialog or toast.
- Full suite passes (21 tests across 7 files, 1 worker); `npm run lint`,
  `npm run typecheck` and `npm run build` pass. 3D walls, the Doors panel and the
  flush drag were checked with temporary screenshots (removed afterwards).
  Nothing was committed or deployed.

### Known limitations
- Flush rooms draw their own wall each, so a shared boundary has two wall boxes
  back to back; there is no automatic merge into one wall.
- Door leaves are still openings only in 3D (no swinging slab).
- Wall thickness above 40 cm is clamped for the 3D render.

## M6 — page navigation and theme consistency (2026-11-30)

### Added: a way out of every page
- The editor header now has a **Dashboard** button in both 2D and 3D modes.
  It saves pending edits first (so a brand-new project is created rather than
  dropped), stays on the page if the save fails, and is disabled while a save
  is already in flight. The desktop-width notice shown below 1024 px gets the
  same button, so the "widen your window" guard is no longer a dead end.
- The landing page's three preview cards were styled like links (arrow, pointer
  cursor, hover lift) but did nothing. They are now real links to `/register`.
- The auth pages only had a home link inside the story panel, which is hidden
  below 900 px. A compact ROOMETRY link now appears on narrow screens.

### Fixed: dashboard cards and modals
- The whole project card opens the project on click, Enter or Space; before,
  only the hover-only eye button worked. Inner edit/delete/more buttons stop
  propagation, and the card has a visible focus ring.
- **Edit Project erased names.** The name field was seeded once at mount, when
  no project was selected yet, so it opened empty and saved `name: ''`,
  silently wiping the title (cards then fell back to "Project N"). The field
  now re-seeds every time the modal opens, and Save is disabled while the name
  is blank.
- Create Project kept its draft name/dimensions after Cancel; opening it again
  showed the abandoned input. Cancel, backdrop and close now reset the form.

### Fixed: project thumbnails crashed the dashboard for older rooms
- `ProjectPlanThumbnail` mapped `room.doors` unconditionally, so any project
  saved or imported before doors existed threw `Cannot read properties of
  undefined (reading 'map')` and took the whole dashboard down. It now treats a
  missing door list as empty, so legacy and imported rooms render again.

### Added: dark theme on the public pages
- The theme toggle did nothing on the landing, auth and dashboard pages because
  they had no dark tokens. `index.css` now defines a `[data-theme='dark']` token
  set, and each page scopes dark values to its own root: dashboard and landing
  palette blocks, auth card/input surfaces, dashboard error banners and import
  overlay, landing header and hero glow. The editor keeps its existing scoped
  palette and gains the shared accent tokens.

### Verification
- New `tests/pages.spec.ts`: preview cards reach `/register`; the narrow-screen
  auth home link returns to `/`; a dashboard card opens its project, the rename
  dialog re-seeds its field and the new name persists to localStorage; dark
  theme computes dark backgrounds on the dashboard and toggles back to light.
- `tests/editor.spec.ts` now clicks the narrow-window back button, and the guest
  flow saves a last edit (9 m width) before leaving through the header button.
  `tests/multi-room-3d.spec.ts` leaves the 3D view through the same button.
- Full suite passes (19 tests across 6 files, 1 worker); `npm run lint`,
  `npm run typecheck` and `npm run build` pass. Nothing was committed or
  deployed.

### Known limitations
- The static plan export is still always light regardless of theme.
- Dark mode is driven by page-scoped tokens; a new page must define its own
  dark values or it will render light.

## M5 — whole-plan 3D scene (2026-11-29)

### Added: every room in the 3D view
- The 3D view now renders the entire floor plan, not just the selected room.
  All rooms sit inside one group that is translated so the selected room's
  centre lands on the scene origin. First-person movement, furniture placement
  and the camera presets keep working in room-local coordinates, so switching
  rooms in the 2D planner re-centres the same 3D scene instead of rebuilding
  it.
- The selected room stays the only interactive one: it owns floor pointer
  handlers and furniture selection, while the surrounding rooms render as
  read-only context. `Room` now takes an explicit `room` prop plus an
  `interactive` flag instead of reading the active room from the store.
- Fog range and the orbit/top camera presets scale with the distance from the
  selected room to the farthest room corner, so a large plan stays framed and a
  single room still fills the view. The stage exposes `data-scene-rooms` and
  `data-scene-focus` attributes for tests.
- Files: `src/scenes/Room.tsx`, `src/components/canvas/Canvas3D.jsx`,
  `src/pages/Editor/Editor.jsx`, `tests/helpers/threeRoomPlan.ts` (new),
  `tests/multi-room-3d.spec.ts` (new), `tests/floor-plan-import.spec.ts`,
  `tests/editor.spec.ts`

### Fixed: furniture placement was blocked by the HUD overlays
- The placement HUD and the nearby-furniture hint use drei `<Html fullscreen>`,
  whose wrapper stretched over the canvas with `pointer-events: auto`. It
  swallowed pointer-down events before React Three Fiber could hit the floor,
  so clicking to place furniture did nothing and the ghost never settled.
  Both overlays now set `pointerEvents: 'none'`; the floor receives the clicks
  again and new furniture stores room-local coordinates (verified as
  `[1.98, 0.4, 0.5]` for the selected room).

### Verification
- A new browser test imports a three-room plan, enters 3D, asserts three scene
  rooms, then switches rooms in the 2D planner and confirms the focused room
  changes with no page errors. The guest 3D test now also asserts a single
  scene room.
- Full suite: 15 Playwright tests pass. Visual checks in Chromium covered orbit,
  top-down and first-person views of the three-room plan, and a placed chair
  persisted into the scene store.
- `npm run lint`, `npm run typecheck`, `npx playwright test` and
  `npm run build` pass. Nothing was committed or deployed.

### Known limitations
- Only the selected room is interactive; switch rooms from the 2D planner.
- Shared walls are drawn once per room a few millimetres apart rather than
  merged into one partition, and the ceiling hides interiors from above.
- The imported test plan has no doors or windows, so 3D glazing on a
  multi-room plan was not visually re-checked; M4 covers openings on a single
  room.

## M4 — 3D window openings and glazing (2026-11-29)

### Added: window cut-outs in the 3D room
- The 3D room walls are now assembled from solid panels around every door and
  window on that wall. A window cuts a real hole (wall below the sill and above
  the header) and gets a four-strip frame with a translucent glass pane. Door
  headers and side panels keep their previous proportions, and every door on a
  wall now renders (previously only the first matching door was found).
- The panel math is a pure helper: columns are split at opening edges,
  overlapping openings are unioned per column, and openings outside the wall
  are ignored. No new dependency and no schema change — rooms have carried
  `windows` since persist v9, so saved projects gain 3D glazing immediately.
- Files: `src/utils/wallOpenings.ts` (new), `src/scenes/Room.tsx`,
  `tests/wall-openings.spec.ts` (new)

### Verification
- Two browser tests cover panel splitting around a door plus a window
  (panel count, remaining area, headers and sill) and unioning of overlapping
  openings while ignoring out-of-bounds offsets.
- Full suite: 14 Playwright tests pass. The guest flow renders the 3D view with
  a window on the wall and asserts no page errors.
- Visual checks in Chromium: exterior orbit views of south/east windows, and a
  first-person interior view showing the north door opening and a framed window
  on the same wall.
- `npm run lint`, `npm run typecheck`, `npx playwright test` and
  `npm run build` pass. Nothing was committed or deployed.

### Known limitations
- Glazing is a single translucent pane with a static frame; there are no
  mullions, openable sashes, thickness or reflections.
- First-person collision is wall-based, so windows do not create pass-through
  gaps (doors do).

## M3 — 2D plan export (SVG + PNG) (2026-11-29)

### Added: export dialog and downloads
- The 2D planner header gains an **Export** button (disabled until a room
  exists). It opens a preview of the complete sheet — rooms with resolved
  colours, door swings, window bands and furniture footprints, plus a scale
  bar, north arrow and title block (project name, room count, total area and
  perimeter, date).
- **Download SVG** writes the serialized sheet directly. **Download PNG**
  rasterizes the same SVG through an `Image` and a 2D canvas (long edge capped
  at 2400 px) and saves a PNG blob. Filenames are slugged from the project name
  (`phase-3-regression.svg` / `.png`). Everything runs in the browser: no new
  dependency, upload or network call.
- The preview scales the whole sheet into the dialog, so the title block and
  scale bar are visible without scrolling.
- Files: `src/utils/planExport.js` (new),
  `src/components/canvas/2d/PlanExportModal.jsx` (new),
  `src/components/canvas/Canvas2D.jsx`,
  `src/components/canvas/2d/CanvasShell.jsx`,
  `src/components/canvas/2d/CanvasHeader.jsx`,
  `src/components/ui/ControlIcons.jsx`, `src/pages/Editor/Editor.jsx`,
  `src/pages/Editor/Editor.css`, `src/styles/floor-map.css`

### Verification
- The guest Playwright flow opens the dialog, checks the preview contains the
  project name, totals, north arrow, scale bar, and one door/window layer, then
  reads both downloads back through the browser: the SVG keeps its markup and
  the PNG starts with the PNG signature and is non-trivial in size.
- `npm run lint`, `npm run typecheck`, `npx playwright test` (12 tests) and
  `npm run build` pass.
- Visual checks in Chromium covered the dialog and the downloaded PNG/SVG for a
  single room and a three-room imported plan (exported totals matched the
  footer), including title-block margins. Nothing was committed or deployed.

### Known limitations
- The export is a static paper-style sheet: it omits the editor grid, rulers,
  selection highlights and chrome, and always uses the light paper palette.
- PNG output is capped at 2400 px on the long edge; use SVG for print scaling.

## M2 — 2D planner geometry, windows and dashboard previews (2026-11-29)

### Added: plan geometry layer (SVG)
- Rooms are now drawn as an SVG layer under the DOM room buttons: filled
  outlines using the resolved room colour, wall thickness, a door opening with
  swing arc and leaf per configured door, and window bands with frame, glass and
  jamb ticks. The existing room buttons remain for labels, resize handles and
  accessible names, so drag/resize and keyboard control are unchanged.
- Files: `src/components/canvas/2d/PlanGeometry.jsx` (new),
  `src/components/canvas/Canvas2D.jsx`, `src/styles/floor-map.css`,
  `src/styles/theme-overrides.css`

### Added: windows (persist schema v9)
- Rooms gain a `windows` list: multiple windows per wall with wall, offset,
  width, height and sill. Values are clamped to the wall span and room height;
  offsets snap to the plan step to avoid floating-point dust. The Planner panel
  has a Windows section (add, edit, remove), and deletes/duplicates carry
  windows with the room.
- **Backwards compatibility:** the persist version moved from 8 to 9. The
  migration adds `windows: []` to older rooms and keeps doors, metadata and
  geometry intact. The same normalization runs on hydration, so older cloud and
  guest projects open cleanly.
- Files: `src/store/useSceneStore.ts`,
  `src/components/layout/Sidebar/planner/PlannerControls.jsx`,
  `src/components/layout/Sidebar/SceneControls.jsx`,
  `src/components/ui/ControlIcons.jsx`

### Added: alignment guides, live metrics and furniture footprints
- Dragging a room now aligns to other rooms' edges/centres and the canvas
  edges/centre within 8 px, drawing dashed blue guide lines.
- Room labels, the canvas footer and room titles show live area (m²) and
  perimeter (m); totals update across all rooms.
- 2D furniture footprints render rotated to the item's Y rotation, can be
  dragged inside their room (respecting the snap step and rotated extents), and
  selection is shared with the 3D view.
- Files: `src/components/canvas/2d/FurnitureFootprints.jsx` (new),
  `src/utils/floorMap.js`, `src/components/canvas/2d/RoomsLayer.jsx`

### Added: dashboard plan previews
- Project cards render a scaled-down SVG plan of the saved rooms (outlines,
  fills and door arcs) instead of a letter placeholder when a plan exists.
- Card dimensions and furniture count are derived from the saved plan/snapshot,
  so they stay correct after the first save instead of showing the creation
  defaults.
- Files: `src/components/ProjectPlanThumbnail.jsx` (new),
  `src/pages/Dashboard/Dashboard.jsx`, `src/pages/Dashboard/Dashboard.css`

### Fixed: rooms created from the dashboard were off-centre
- **Problem:** `handleCreateProject` stored rooms in canvas coordinates
  (`x: 2, z: 2`) while the editor treats room coordinates as world-centred.
  New projects opened with the room pushed into the bottom-right and partly
  outside the workspace; older such projects stayed off-centre on load.
- **Fix:** new projects centre the room at the origin, and loading a snapshot
  clamps every room into the current canvas, so existing projects are repaired
  visually (and on their next save) without deleting data.
- Files: `src/pages/Dashboard/Dashboard.jsx`, `src/pages/Editor/Editor.jsx`

### Fixed: 3D test race
- The 3D canvas mounts before R3F finishes creating its WebGL renderer. The
  test previously probed `getContext` immediately, which could claim the canvas
  with a different context type and break renderer creation. `Canvas3D` now
  exposes `data-renderer-ready` from `onCreated`, and the test waits for it.
- Files: `src/components/canvas/Canvas3D.jsx`, `tests/editor.spec.ts`

### Verification
- Playwright covers the v8→v9 window migration, window add/clamp/duplicate/
  remove, doors and windows rendering in the SVG plan, live area/perimeter text,
  window persistence through save/reload, and the existing undo/redo, autosave,
  3D and import flows (12 tests).
- `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass.
- Visual checks in Chromium covered the 2D plan in light/dark themes (doors,
  windows, guides, footprints), the dashboard plan thumbnails, and the
  centred-room fix. No code was committed or deployed.

### Known limitations
- Windows are drawn in the 2D plan only; the 3D room still models walls with
  door openings but no window cut-outs.
- The dashboard still uses its light palette in dark mode (pre-existing).

## M1 — Room metadata, undo/redo, autosave and shortcuts (2026-11-29)

### Added: room type, floor colour and notes (persist schema v8)
- Each room now stores a `type` (living, bedroom, kitchen, bathroom, dining,
  office, hallway, storage, other), an optional custom `color` and up to 500
  characters of `notes`. Choosing a type supplies the default floor colour; the
  colour picker can override it and "Use type colour" resets it. The 2D plan
  shows the resolved colour and a matching room-type icon.
- **Backwards compatibility:** the persist version moved from 7 to 8. The
  migration keeps saved geometry, adds `type: 'other'`, `color: null` and
  `notes: ''` to older rooms, normalizes colours, clamps notes, discards the
  obsolete `room`/`livePreview` fields, and resets the new session-only history
  counters. Hydration uses the same room normalization, so older cloud
  snapshots and guest projects gain the defaults when loaded.
- Files: `src/config/roomTypes.ts` (new), `src/store/useSceneStore.ts`,
  `src/components/layout/Sidebar/planner/PlannerControls.jsx`,
  `src/components/canvas/2d/RoomsLayer.jsx`, `src/styles/floor-map.css`,
  `src/styles/theme-overrides.css`, `src/styles/controls.css`,
  `src/pages/Dashboard/Dashboard.jsx`

### Changed: room edits snap to the configured step
- **Problem:** room geometry was previously rounded to whole metres by some
  paths while the canvas allowed a sub-metre snap step, so typing 4.5 m could
  silently become 5 m.
- **Fix:** moves, creates and resizes quantize to the effective snap step
  (0.1 m by default, 0.01 m when snapping is disabled), with four-decimal
  rounding. Width/depth/origin inputs now use 0.1 m increments, and the
  workspace hint no longer claims a fixed metre grid.
- Legacy persisted geometry is still rounded to metres by the migration so
  existing saved plans do not shift.

### Added: undo and redo
- Document snapshots cover walls, floor, ceiling, furniture, rooms and canvas
  size. The header gains Undo/Redo buttons with disabled states, plus
  `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` and `Ctrl+Y`. History is capped at 50 steps.
- Consecutive edits with the same key (dragging a room, typing dimensions or
  notes) coalesce within 900 ms into one step. Undo/redo restore the document
  but keep the current camera, UI mode and snap settings.
- History is session-only: it is excluded from persistence and is cleared on
  reload, project load and reset.

### Added: autosave, save status and Ctrl/Cmd+S
- Existing projects autosave 1.5 s after the last document change. Brand-new
  projects still need one manual save because saving creates the project.
  Concurrent saves are queued, and a revision captured at the start of each
  save prevents edits made mid-save from being marked clean.
- The header shows Saved / Unsaved changes / Saving… / Save failed, and the
  browser warns before closing a tab with unsaved changes. `Ctrl/Cmd+S` runs a
  manual save; the existing toast still confirms it.
- Files: `src/pages/Editor/Editor.jsx`, `src/pages/Editor/Editor.css`

### Added: shortcut reference and duplicate room
- A Keyboard shortcuts dialog (toolbar button or `?`) lists General, 2D Plan
  and 3D View keys, closes with Escape, restores focus and traps nothing outside
  its dialog. Shortcuts are ignored while typing in form fields.
- The Planner panel gains **Duplicate**, which copies a room, its metadata, notes
  and doors into the first free adjacent slot (right, below, left, above) and
  selects the copy. If no slot fits, an inline constraint message explains why.
- Files: `src/components/ShortcutHelpModal.jsx` (new),
  `src/components/ui/ControlIcons.jsx`,
  `src/components/layout/Sidebar/SceneControls.jsx`,
  `src/components/layout/Sidebar/planner/PlannerControls.jsx`

### Fixed: editor dialogs and dark sidebar chrome
- **Problem:** the room delete confirmation and planner constraint dialogs used
  `planner-modal-*` classes that had no CSS, so they appeared as unstyled inline
  blocks. The side-panel header also forced a light background through an inline
  Framer Motion value, and the new notes textarea had no dark-mode rule.
- **Fix:** added shared overlay/card/action styles and accessible dialog labels,
  moved the panel-header background into CSS with a dark override, and extended
  the dark form-control rules to include textareas and colour inputs.
- Files: `src/components/canvas/2d/ConfirmDeleteModal.jsx`,
  `src/components/canvas/2d/ConstraintModal.jsx`, `src/pages/Editor/Editor.jsx`,
  `src/pages/Editor/Editor.css`, `src/styles/controls.css`

### Verification
- Playwright now covers v6→v8 and v7→v8 migration, room metadata defaults,
  step quantization, note truncation, undo coalescing and redo, duplicate
  placement and failure messages, header save status, shortcut dialog open and
  Escape, undo/redo via the UI, autosave of an existing guest project, and the
  existing create/save/reload/3D/import flows.
- `npm run lint`, `npm run typecheck`, `npm test` (10 tests) and `npm run build`
  were run; no code was committed or deployed.

## Production white screen and first-load animations (2026-11-27)

### Fixed: Vercel deployment rendered a blank page
- **Root cause:** `src/firebase/firebase.js` threw during module evaluation when `VITE_FIREBASE_API_KEY` was absent. Vite inlines environment variables at build time, so a Vercel build without the Firebase variables produced JavaScript that failed before React could mount. The browser console showed `Firebase is not configured...`, `#root` stayed empty, and the landing page never rendered.
- **Fix:** Firebase is now optional at boot. The app exports `null` auth/database clients when configuration is missing, logs a development warning instead of throwing, and keeps the landing page and guest mode working. Auth pages display the deployment configuration message, and Firebase consumers guard against missing clients.
- Files: `src/firebase/firebase.js`, `src/firebase/projects.js`, `src/App.jsx`, `src/pages/Auth/Auth.jsx`, `src/pages/Dashboard/Dashboard.jsx`, `src/pages/Editor/Editor.jsx`
- **Deployment action required:** add `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID` and `VITE_FIREBASE_APP_ID` to the Vercel project's Production and Preview environments, then redeploy. Existing deployments do not pick up newly added environment variables.

### Added: SPA routing for Vercel
- Added `vercel.json` with a rewrite to `index.html`. Without it, the landing page loads but deep links such as `/dashboard`, `/login` and `/app/:projectId` return 404 on refresh because Vercel looks for matching files.

### Fixed: landing animations were skipped on the first visit
- **Root cause:** `<AnimatePresence initial={false}>` in `src/App.jsx` set the presence context's `initial` flag to `false`. Framer Motion uses that flag to block initial animations for all nested motion components, so the landing header and hero content jumped straight to their final state on a cold load. Navigating back later remounted them normally, which is why the animations appeared to work on subsequent visits.
- **Fix:** removed `initial={false}`; the first page load now runs the same entrance transitions as later navigations.
- Files: `src/App.jsx`

### Verification
- Reproduced the blank production page with `VITE_FIREBASE_API_KEY=` and a production build: before the fix `#root` had zero children and the Firebase error was the only page error. After the fix the landing page, login notice and guest dashboard all render with no page errors.
- Confirmed the first-load landing header now starts at `opacity: 0` with a vertical offset and transitions to its final position in Chromium.
- `npm run typecheck`, `npm run lint`, the Playwright suite and `npm run build` pass.

## Floor plan image import (2026-11-27)

### Added: dashboard image-to-plan workflow
- The dashboard's **Import Floor Plan** action accepts a PNG, JPEG, WebP or BMP, previews coloured room bounds, lets the user calibrate scale and wall contrast, and creates an editable multi-room 2D project. Processing stays in the browser; the source image is not sent to Firebase.
- Added an end-to-end Playwright test that uploads a three-room plan with two door openings, requires exactly three detected rooms, creates the project and checks every imported room against the editor canvas boundaries.
- Files: `src/components/FloorPlanImportModal.jsx`, `src/pages/Dashboard/Dashboard.jsx`, `src/pages/Dashboard/Dashboard.css`, `src/utils/floorPlanAnalyser.js`, `tests/floor-plan-import.spec.ts`

### Fixed: room detection merged rooms and included the background
- **Root cause:** the initial analyser expanded bright floor pixels to close gaps. That also erased thin walls and joined neighbouring rooms, while the large bright area outside the plan became another candidate room.
- **Fix:** expand the dark wall mask instead, bridge only short wall gaps with wall support on both sides, then find enclosed bright regions. Regions touching the image edge are treated as exterior background, and small or very sparse regions are discarded.
- Door-sized gaps up to 1.2 m at the supplied scale are sealed so connected rooms can be detected separately. Larger openings remain connected intentionally; arbitrary floor-plan recognition is not guaranteed.
- Files: `src/utils/floorPlanAnalyser.js`

### Fixed: imported plans appeared in the wrong part of the canvas
- **Root cause:** image coordinates start at the top-left, but editor room coordinates are centred on the canvas. The initial import copied image coordinates directly, shifting rooms toward one corner or outside the editable bounds.
- **Fix:** translate every detected room by half the source image's real-world width and depth, then add an even canvas margin. Preview dimensions remain unrounded so overlays continue to line up with the source image.
- The editor no longer replaces an existing project's name with the selected room's name; new unsaved projects retain the previous automatic naming behaviour.
- Files: `src/pages/Dashboard/Dashboard.jsx`, `src/pages/Editor/Editor.jsx`

### Import limitations and verification
- Detection is intended for straight-down, high-contrast images with dark walls and a light exterior margin. Irregular rooms are represented by editable rectangular bounds, room labels are named manually, and skewed or furniture-heavy images may need manual correction. No AI service, OCR dependency or schema change was introduced.
- Image object URLs are released after loading, stale analysis responses are ignored, and project creation is disabled while an import is in progress.
- Updated the existing save test for the current "Project saved!" status text.
- **Verified:** `npm run typecheck`, `npm run lint` and all 6 Playwright tests pass, including guest save/reload, live WebGL and the three-room image import.

## Phase 3 — Regression tests, type safety and tooling (2026-11-25)

### Added: repeatable desktop browser regression tests
- Added Playwright with a 1440 px desktop viewport and software WebGL support. The suite covers unauthenticated editor redirects, the narrow-window guard, guest project creation, editing, save and reload, sidebar state after reload, live 2D/3D canvases, v6-to-v7 migration, and room editing without a mirrored `room` field.
- Added `npm test`, `playwright.config.ts` and `tests/`; browser reports are ignored by git. Install the test browser once with `npx playwright install chromium`.
- **Verified:** all 5 tests pass, including a live non-zero WebGL canvas and a guest save/reload round-trip with no legacy snapshot fields.

### Added: TypeScript and TypeScript-aware lint checks
- Added `typescript` and `typescript-eslint` as development dependencies. `@types/react` and `@types/react-dom` were already present, so no duplicate type packages were needed.
- Added `npm run typecheck`; the existing tsconfig now uses TypeScript 6-compatible relative path aliases and includes the test files. ESLint now covers `.ts` and `.tsx` as well as JavaScript.
- **Root cause:** Vite transpiles TypeScript without checking it, and the old ESLint config ignored TypeScript files entirely. Type errors and unsafe hook patterns could therefore pass both build and lint.
- Files: `package.json`, `package-lock.json`, `tsconfig.json`, `eslint.config.js`

### Fixed: stale sidebar tools after loading or switching modes
- **Root cause:** `activePanel` copied `floorPlan.uiMode` only during the first render. Loading a project later switched the store to draw mode but could leave Visual Tools selected.
- **Fix:** panel selection is tagged with the mode it belongs to. When the mode changes, the matching Planner Tools or Visual Tools panel is selected immediately without a state-update effect.
- Files: `src/components/layout/Sidebar/SceneControls.jsx`

### Fixed: issues exposed by the expanded checks
- Moved the 2D wheel handler ref update out of render and into an effect; removed unused drei imports; typed R3F pointer events and the legacy furniture `color` field; preserved texture memoization with explicit repeat values.
- Converted the unused texture utility's CommonJS `module.exports` block to ES-module exports, matching the rest of the app.
- Replaced Vite config `__dirname` usage with `import.meta.dirname` for compatibility with Vite's native config loader.
- Files: `src/components/canvas/Canvas2D.jsx`, `src/components/canvas/3d/FurnitureModels.jsx`, `src/components/canvas/3d/CameraSync.jsx`, `src/scenes/Room.tsx`, `src/store/useSceneStore.ts`, `src/utils/textures.js`, `vite.config.js`

### Changed: dependency security updates
- Applied non-breaking `npm audit fix` updates. This removed the reported critical advisories and reduced production findings from 13 to 4.
- Four high-severity advisories remain in Firebase's `@grpc/grpc-js` chain. npm's only suggested fix is a forced downgrade to Firebase 9.14.0, so it was deliberately not applied.

### Verification and remaining external checks
- `npm run typecheck`, `npm run lint`, `npm test` (5 tests), and `npm run build` pass. The 3D chunk remains lazy-loaded and is approximately 993 kB after the dependency updates.
- No Firestore deployment, signed-in cloud test, commit, push, secret-file change, or user-data deletion was performed. The empty untracked `null/` directory remains pending removal approval.

## Phase 2 — Security rules, timestamp normalisation, desktop guard (2026-11-23)

### Added: versioned Firestore security rules
- **Root cause:** the repo contained no `firebase.json` or rules file, so there was no reviewable guarantee that users can only read and write their own projects.
- **Fix:** added `firestore.rules` and `firebase.json`. `rooms` documents are readable, updatable and deletable only by the signed-in user whose uid matches the document's `uid`; creation requires the new document to carry the caller's uid; everything else is denied by default.
- **Not deployed:** deploying rules changes shared infrastructure. Run `firebase deploy --only firestore:rules` only after confirming your current production rules with `firebase firestore:rules` (or the console). Legacy `rooms` documents without a `uid` field will stop being accessible to clients once these rules are live.
- Files: `firestore.rules`, `firebase.json`

### Added: documented environment configuration
- Added `.env.example` listing the `VITE_FIREBASE_*` variables the app reads. The hardcoded fallbacks in `src/firebase/firebase.js` were intentionally left in place so local development keeps working without a `.env`; removing them should happen once a real `.env.local` exists.
- Files: `.env.example`

### Fixed: dashboard ordering with mixed timestamp types
- **Root cause:** projects were ordered by `createdAt` in Firestore, but records mix Firestore Timestamps (newer) with ISO strings (guest/legacy), and Firestore sorts by value type before value, so legacy projects could appear first.
- **Fix:** fetch the user's rooms and sort in the client after normalising `createdAt` (Timestamp, Date, number or ISO string) with `updatedAt` as fallback. This also removes the composite index requirement for `where('uid') + orderBy('createdAt')`.
- Files: `src/pages/Dashboard/Dashboard.jsx`

### Added: desktop width guard for the editor
- **Root cause:** below roughly 960 px the two open side panels consumed the whole row, leaving the canvas 0 px wide, and header content overflowed horizontally.
- **Fix:** below 1024 px the editor renders an explicit "Roometry needs a wider window" notice instead of a broken, zero-width canvas. Above that width behaviour is unchanged.
- Files: `src/pages/Editor/Editor.jsx`, `src/pages/Editor/Editor.css`

### Changed: floor-plan room is authoritative for room dimensions
- **Root cause:** `room` was persisted as a second copy of the selected floor-plan room's dimensions, and hydration trusted that stale copy until the editor explicitly re-synced. The unused `setRoomDimensions` action could also change `room` without touching the floor plan, quietly breaking the mirror.
- **Fix:** the persist layer now re-derives `room` from the selected `floorPlan.rooms` entry during hydration (`merge`), so a stale persisted copy can never leak into the scene; removed the dead `setRoomDimensions` action. A full collapse (deleting the mirrored state entirely) remains for a later phase because it touches every 2D/3D consumer. Superseded by the entry below.
- Files: `src/store/useSceneStore.ts`

### Changed: mirrored `room` state removed (persist v7)
- **Root cause:** the 3D view read a second, duplicated copy of the selected room's dimensions (`state.room`). Every mutation either had to re-sync that copy or leave it stale until the next 3D entry, and the `Live 3D preview while editing` toggle only existed to control that hidden copy.
- **Fix:** `room` is deleted from scene state, persisted data and saved snapshots. `DEFAULT_ROOM_DIMENSIONS` covers the empty-scene case, and consumers read the selected floor-plan room through the new `useActiveRoom` selector (stable object reference, so no extra re-renders). `syncRoomToScene`, `applySelectedRoomToScene` and the `livePreview` flag/ toggle were removed; entering 3D now simply switches mode. The persist version is bumped 6 → 7 and both `migrate` and `merge` strip `room`/`livePreview`, including data resurrected from older project records. `partialize` now writes an explicit floor-plan field list so removed keys cannot be saved back.
- **User-visible change:** the "Live 3D preview while editing" checkbox is gone. With the duplicate removed there is nothing left to defer — the 3D view always matches the floor plan.
- **Verified:** a real v6 localStorage record migrated to v7 (room and livePreview gone, room geometry intact); editing the room width in the 2D panel changed the 3D render; guest save wrote a snapshot without `room`/`livePreview`; production preview create → open → save worked and the 3D context stayed alive with no console errors.
- Files: `src/store/useSceneStore.ts`, `src/pages/Editor/Editor.jsx`, `src/pages/Dashboard/Dashboard.jsx`, `src/components/canvas/Canvas3D.jsx`, `src/components/canvas/Canvas2D.jsx`, `src/scenes/Room.tsx`, `src/components/layout/Sidebar/SceneControls.jsx`, `src/components/layout/Sidebar/planner/PlannerControls.jsx`

### Changed: 2D/3D canvases are code-split
- **Root cause:** three.js, React Three Fiber, drei and postprocessing were bundled into the entry chunk and loaded on every route, including the dashboard and auth pages.
- **Fix:** `Canvas2D` and `Canvas3D` are now `React.lazy` imports with a loading panel fallback. Initial JS dropped from 1,918 kB (587 kB gzip) to 799 kB (244 kB gzip); the 3D scene ships as a 1,081 kB (331 kB gzip) chunk fetched only when the editor mounts it.
- Files: `src/pages/Editor/Editor.jsx`

### Changed: editor route is lazy-loaded
- **Root cause:** `App.jsx` imported every page from the `@pages` barrel, so the editor page, its scene store, the planner and the editor CSS were in the entry chunk even for visitors who only saw the landing, login or dashboard.
- **Fix:** the app shell imports `Landing`, `Auth` and `Dashboard` directly and loads `Editor` with `React.lazy` + `Suspense` (fallback: "Loading studio..."). `Editor` was removed from the `@pages` barrel (with a comment) so a future barrel import cannot silently pull it back into the entry chunk.
- **Result:** production entry JS 799 → 753 kB (244 → 234 kB gzip). Opening the editor fetches its own 38 kB chunk plus 17 kB CSS, 13 kB store, 17 kB planner, and icons; the 3D chunk (1,081 kB) is still only fetched when the 3D view opens. Verified dev and production preview: dashboard requests only the entry chunk, the editor route loads its chunks, 3D stays unloaded in 2D, console clean, unauthenticated `/app/:id` still redirects to `/login`.
- Files: `src/App.jsx`, `src/pages/index.js`

### Changed: project README
- Replaced the stock Vite template README with a project overview: stack, setup, Firebase env vars and rules deployment, guest vs signed-in behaviour, source layout, notable design decisions and known limitations.
- Files: `README.md`

## Phase 1 — Save/load integrity and crash containment (2026-11-23)

### Fixed: projects loading stale or losing saved changes
- **Root cause:** the app kept two copies of the same data (top-level `floorPlan` on the project record and `snapshot.floorPlan`), and the editor also re-applied a snapshot passed through router `location.state` on every mount. After a reload the router state still existed, so older data silently overwrote what was saved.
- **Fix:** the editor now loads a project only by its id — from `localStorage` for guests or Firestore for signed-in users — preferring `snapshot.floorPlan` and falling back to the legacy top-level `floorPlan`. Saves mirror `floorPlan` back to the top level. The router-state application effect was removed.
- Files: `src/pages/Editor/Editor.jsx`, `src/firebase/projects.js`

### Fixed: cloud "New Project" failing and guest saves silently not saving
- **Root cause:** project creation called `updateDoc` on a document that did not exist yet, and guest saves only updated a record they expected to already be in storage, so a missing record did nothing.
- **Fix:** creation uses `setDoc` with `uid`, `id` and `serverTimestamp()`; guest saves upsert (create or update) with an id and `createdAt`; a missing identity now throws a visible error, and failures render a dismissible banner on the dashboard.
- Files: `src/pages/Dashboard/Dashboard.jsx`, `src/pages/Dashboard/Dashboard.css`, `src/pages/Editor/Editor.jsx`

### Fixed: `/app` reachable without signing in or choosing guest mode
- **Root cause:** the editor route mounted before Firebase auth had resolved, so an unauthenticated visitor could land on a project URL directly.
- **Fix:** a route guard waits for `onAuthStateChanged`, then allows signed-in users and guests only; everyone else is redirected to `/login` with the original path in `state.from`. The guest exit now exists on both the Login and Register screens and honours `from` (Register previously referenced the browser `window.location` and always went to `/dashboard`).
- Files: `src/App.jsx`, `src/pages/Auth/Auth.jsx`

### Fixed: seeded rooms overflowing the 2D canvas
- **Root cause:** new projects wrote room dimensions with no margin and inconsistent pixels-per-metre values, so the first room could sit outside the visible canvas.
- **Fix:** width/depth and zoom inputs are clamped, rooms are seeded with a 2 m margin and a consistent 36 px/m scale, and the canvas is sized around the room.
- Files: `src/pages/Dashboard/Dashboard.jsx`

### Fixed: invalid texture URLs crashing the 3D view
- **Root cause:** any string typed into a texture field was passed to `useTexture`, which throws for unsupported URLs; surfaces also mutated shared texture settings.
- **Fix:** URLs are validated (http/https, data URLs, or `/path`) and committed on blur/Enter with an inline error (Escape reverts). A bundled 1×1 fallback texture is used when no texture applies, and each surface clones its texture so repeats do not leak between surfaces.
- Files: `src/utils/textureUrl.js`, `src/components/layout/Sidebar/scene/SceneControlsPanel.jsx`, `src/styles/controls.css`, `src/scenes/Room.tsx`

### Fixed: blank page when 2D/3D rendering fails
- **Root cause:** nothing caught render errors from the canvases, and a lost WebGL context left a dead canvas with no recovery path.
- **Fix:** an error boundary around the canvases shows a recovery panel with "Try again" instead of a blank screen; the 3D canvas listens for `webglcontextlost`/`webglcontextrestored`, shows a retry overlay, and remounts the renderer on restore.
- Files: `src/components/canvas/CanvasErrorBoundary.jsx`, `src/components/canvas/Canvas3D.jsx`, `src/pages/Editor/Editor.jsx`, `src/pages/Editor/Editor.css`

### Verification
- `npm run build` passes: 1,918.47 kB JS (587.13 kB gzip), 85.46 kB CSS (15.70 kB gzip).
- ESLint is clean on the changed JS/JSX files. `src/scenes/Room.tsx` is not covered by the current ESLint flat config (pre-existing gap; the build still type-checks it).
- Verified in the browser: guest save/reload round-trip, seed-room normalisation, invalid texture URL rejection (nothing persisted), access-gate redirect with `from`, guest return to the project from Login, guest entry from Register, dashboard listing, and the error-boundary retry after a real WebGL context loss.
- Not yet verified: signed-in cloud create/save (no test account available in the current environment); 1024/1440 px visual checks (the in-app browser viewport is constrained).

### Known limitations (not addressed in Phase 1)
- Below roughly 960 px window width, both sidebars open leave the canvas 0 px wide and the header scrolls horizontally. The app targets desktop widths of 1024 px and above.
- Dashboard ordering can misplace legacy projects because `createdAt` may be a Firestore Timestamp or an ISO string.
- No Zustand persist version bump was needed: persisted data shape did not change in this phase.
