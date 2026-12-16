# Roometry

A desktop web app for planning interiors: sketch a floor plan in 2D, then walk
or orbit through the same room in 3D at real-world scale. Rooms, doors, wall and
floor materials and furniture live in one scene state, so edits in the planner
show up immediately in the 3D view.

The editor targets desktop screens (1024 px and wider); smaller windows show a
"needs a wider window" notice instead of a broken layout. The public pages,
sign-in and dashboard are responsive down to 375 px and use touch-friendly
44 px controls, so the app is comfortable for keyboard, touch and
screen-reader users.

**Live app:** https://roometry-app.vercel.app/

## Interactive workspace

The landing page leads with a furnished 3D sample room you can drag to orbit or
drive from keyboard-accessible camera buttons, with wall finishes and
daylight/evening lighting; the room drifts slightly toward the pointer and the
sample sheet tilts in perspective. This independent sample never changes saved
projects. The illustration reserves the preview space while the 3D module waits
for the room to fit in view, the page to finish loading and browser idle time.
On mobile, scroll the sample into view to load it; wide-screen previews load
automatically when visible. Camera and finish controls enable only after the
scene is ready. Browsers without WebGL2, or with a failed scene download, receive
a static room illustration and working navigation. Below the hero, a pinned scroll
story walks one plan through import, room correction and 3D as three drafting
sheets that crossfade with a progress rule, followed by a six-item capability
grid and a closing call to action.

The shared room logo and favicon, a light-first warm stone-and-paper palette with
a blueprint-slate accent (dark is opt-in through the theme toggle and uses a
cool slate-ink set), Bitter and Archivo type, clearer account and browser-storage
guidance, and grouped editor actions carry through the landing page, account
pages, dashboard and editor. The editor keeps its Simple/All tools modes and
includes guidance for the active canvas view.

## Stack

- **React 19 + Vite 8** (rolldown build) with `react-router-dom` 7
- **three.js / React Three Fiber / drei / postprocessing** for the 3D view
- **Zustand 5** with `persist` for the scene (localStorage, key `roometry-scene`)
- **Firebase** Auth (email/password) and Firestore (`rooms` collection) for signed-in projects
- **framer-motion** for the motion system (hero entrances, a pinned scroll story,
  pointer tilt, scroll-timeline rules, scroll progress, staggered cards, dialogs
  and page transitions), **Tailwind CSS 4** plus hand-written CSS for layout

## Getting started

Requires Node.js 22.19+ for the complete toolchain; latest verification used Node 26.7.0.

```bash
npm install
npm run dev      # dev server on http://localhost:5173
npm run build    # production build in dist/
npm run preview  # serve the production build locally
npm run lint     # ESLint (JS/JSX/TS/TSX)
npm run typecheck # TypeScript checks without emitting files
npm test         # Playwright desktop regression tests
npm run check:bundle # initial static-JS graph + entry/editor chunk budgets
npm run check:contrast # light/dark token contrast
npm run check:performance # production Lighthouse: 3 mobile, then 3 desktop runs
npm run check    # lint + typecheck + build + bundle + contrast + performance
```

### Repeatable performance check

Build first, then run `npm run check:performance`. It starts its own production
preview on `127.0.0.1:4173`, runs three cold Lighthouse mobile-default audits
followed by three desktop-preset audits, and fails if either median Performance
score is below 80. Keep port 4173 free and avoid running builds, browser tests or
other CPU-heavy work during the measurements. Chromium must be installed.

To audit a deployed URL instead:

```bash
npm run check:performance -- https://roometry-app.vercel.app/
```

JSON audits and a summary with timestamps, hardware, browser, throttling,
Performance, LCP, TBT, CLS, Speed Index, transferred/decoded JavaScript and top
opportunities are saved under the ignored `screenshots/performance/` directory.
`PERF_RUNS` changes the repetition count; `PERF_LABEL` names the evidence folder.
The default threshold stays 80; `PERF_MIN_SCORE=0` is only for recording a failing
baseline, not a green checkpoint. `CHROME_PATH` can select an installed Chromium.
The check rejects audits that redirect to a different origin, path or query, so a
fast login/error page cannot pass as the requested landing page.

The 2026-12-16 final local production control improved from mobile **59 → 97**
and desktop **93 → 88** (three-run medians; the earlier full control was 96/88).
Local mobile script transfer fell from 642.9 to 128.1 KiB and TBT from 1619 to
79 ms. Desktop still initializes the visible 3D sample and pays for
geometry/render setup; its final after-control TBT is 288 ms. The mobile preview
loads when scrolled fully into view, not after an audit-specific timer.

After implementation commit `8b8a375` reached the public URL, the same deployed
audits improved from mobile **47 → 98** and desktop **88 → 90**. Mobile LCP fell
from 5451 to 2290 ms, TBT from 1411 to 78 ms, Speed Index from 4468 to 2147 ms,
and script transfer from 522.1 to 132.3 KiB; CLS stayed zero. Desktop after:
LCP 670 ms, TBT 265 ms, CLS zero, Speed Index 674 ms and scripts 374.7 KiB.
Remaining mobile opportunities are about 60 KiB unused JS and 150 ms
render-blocking CSS; desktop still pays for visible 3D startup. Live audit fetch
times span 18:23:54–18:24:42 UTC; raw evidence is in
`screenshots/performance/after-deployed-2026-12-16T18-23-51-112Z/`.

Measurements used Lighthouse 13.8.0, Headless Chrome 159, Node 26.7.0, an Intel
i5-1245U (12 logical CPUs), and 15.7 GiB RAM. Mobile used the default simulated
4× CPU slowdown, 150 ms RTT, 1638.4 Kbps throughput and 412×823 viewport; desktop
used Lighthouse's desktop preset. Scores vary with machine load and network.
The incident's detailed evidence and verification notes are in `CHANGELOG.md`.

After the 2026-12-17 materials, furniture and lighting checkpoint, the same local
production check scored mobile **96** (97/96/96; LCP 2560 ms, TBT 79 ms, CLS 0,
Speed Index 1527 ms) and desktop **88** (89/88/87; LCP 375 ms, TBT 276 ms, CLS 0,
Speed Index 279 ms). Initial static JavaScript stayed at 127.3 KiB gzip across
two files, and the editor chunk measured 37.8 KiB gzip; raw evidence is in
`screenshots/performance/check-2026-12-16T19-48-14-708Z/`. Headless visual QA
screenshots of both pickers and the lit scene were inspected under
`screenshots/qa-*-2026-12-17.png`; they caught and led to fixes for clipped
thumbnail cards and overly dim physical fixture lights. The final verification
run passed all **219 Playwright tests** in 9.5 minutes, and `npm run check`
(lint, typecheck, build, bundle, contrast and Lighthouse) exited 0.

For the browser tests, install Chromium once with `npx playwright install chromium`.
Playwright starts Vite automatically and checks the auth redirect, desktop-width
notice (and its way back to the dashboard), guest create/save/reload flow, v6→v9
scene migrations, multi-room floor-plan import accuracy, room metadata and
snapping, undo/redo coalescing,
duplicate-room placement, the Help dialog and first-run guidance, the
simple/all-tools sidebar, autosave, door/window rendering and
persistence in the 2D plan, live area/perimeter text, live design metrics, the
SVG/PNG plan export downloads, 3D wall openings and window glazing, live 2D/3D
canvases at a 1440 px viewport, landing reveal and hover motion,
`tests/motion-system.spec.ts` (hero entrance, scroll progress, pinned story
crossfade and progress, view-timeline rules, hero pointer tilt, card stagger
and hover, dialog entrance, and the reduced-motion static paths),
landing/auth/dashboard navigation, dashboard
rename persistence, dark-theme backgrounds, and normal-text contrast of the
landing, dashboard, sign-in and registration primary buttons in both themes.
`tests/ui-guidelines.spec.ts` additionally audits every page in both themes for
4.5:1 text contrast, a 12 px minimum text size, one `h1` with ordered headings,
44 px touch targets, no horizontal overflow, a descriptive title/description
and a working skip link. `tests/save-states.spec.ts`, `tests/save-conflicts.spec.ts`
and `tests/crash-recovery.spec.ts` cover the honest save badge, two-tab
conflict choices and closed-tab recovery; `tests/cloud-conflicts.spec.ts`
runs the real Firestore SDK against its offline cache.

### Supported browsers

Roometry targets the current versions of Chrome, Edge, Firefox and Safari on
desktop. The 3D view needs WebGL2, guest projects use `localStorage`, and the
crash-recovery copy of unsaved edits uses IndexedDB. Mobile browsers are not
supported: below a 1024 px window the editor shows a notice and a way back to
the dashboard.

### Firebase configuration

The app reads its Firebase web config from Vite env vars:

```
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET
VITE_FIREBASE_MESSAGING_SENDER_ID
VITE_FIREBASE_APP_ID
```

Copy `.env.example` to `.env.local` and fill in the values for local
development. Vite embeds these values at build time.

Firebase web config values are public identifiers, not secrets — they are safe
to ship, but access is controlled by security rules. No fallback config is
committed. If the variables are missing, the landing page and guest mode still
load, and the auth pages show a configuration notice instead of crashing.

#### Vercel

Add the same six variables under **Project Settings → Environment Variables**
for the Production and Preview environments, then redeploy. Environment changes
do not apply to an existing deployment; Vercel must build again.

`vercel.json` rewrites client-side routes such as `/dashboard` and
`/app/:projectId` to `index.html`. Without it, refreshing or opening a deep link
on Vercel returns a 404 even though the landing page works.

### Firestore rules

`firestore.rules` (registered in `firebase.json`) allows each signed-in user to
read, create, update and delete only `rooms` documents whose `uid` matches their
own uid, and denies everything else. Deploy them with:

```bash
firebase deploy --only firestore:rules
```

Check the currently deployed rules first — older `rooms` documents without a
`uid` field will no longer be readable by clients once these rules are live.

## Using the app

- **Guest mode** — from the login or register screen, "Continue as guest" opens
  the dashboard backed by localStorage (`roometry_guest_rooms`). Projects are
  kept in this browser only.
- **Signed-in mode** — projects are stored in Firestore under the user's uid and
  follow the user across browsers.
- **Dashboard** — project cards show a mini plan preview of the saved rooms,
  plus the current room dimensions and furniture count. Each card is a real
  button with separate named Open, Rename and Delete actions, so keyboard and
  screen-reader users do not fight nested buttons; concave plans are previewed
  by their real outline.
- **Import Floor Plan** — choose **Import Floor Plan** on the dashboard and
  upload a PNG, JPEG, WebP or BMP. Enter the image scale, adjust wall contrast,
  review the detected rooms and create an editable 2D project. Walls drawn as
  double outlines (hollow rings) are kept as walls, solid title blocks are
  ignored when measuring the plan outline, and door gaps are sealed before
  rooms are traced, so a multi-room scan comes through as separate rooms rather
  than one merged space. Pixel analysis
  runs in a background worker, so the dialog stays responsive and shows a
  loading state; closing it, going Back or choosing another image cancels the
  pending run. The importer runs locally in the browser; images are not
  uploaded to Firebase. Any corrections you make survive a cancelled or failed
  re-detect.
- **Editor** — `/app` or `/app/:projectId`. The left panel holds layer and scene
  controls, the canvas toggles between the 2D planner and the 3D view, and the
  right panel edits the selected room. The sidebar starts in **Simple** mode
  (Workspace and Rooms); **More tools: doors, windows, room shape** reveals the
  advanced sections and switches to **All tools**, and the choice is remembered
  in this browser. A first-run card offers a three-step tour, and the header
  help button (or `?`) opens a Help dialog with a **Basics** walkthrough and the
  shortcut list. Rooms carry a type, floor colour and
  free-text notes; the type sets the default colour and icon in the 2D plan.
  The 2D plan draws wall outlines, door swings, window bands, alignment guides
  and furniture footprints, with live area/perimeter readouts. Rooms are
  editable polygons: drag corners, add a corner at an edge midpoint, delete a
  corner, or reset to a rectangle; outlines that would cross themselves are
  refused. The panel collapses to a 44 px rail so its expand control stays
  reachable, and every dialog traps focus and closes on Escape. Doors and
  windows are configured per wall in the Planner panel: Offset is metres from
  the wall centre (negative moves toward the wall's start), Start/Centre/End
  snap an opening flush to either wall end, and every door and window row has
  its own Edit and Remove buttons. The 3D view renders every room, gives the
  walls their real thickness (boxes, not paper-thin planes) and mirrors the
  openings with window glazing set mid-wall. **Export** in the 2D header
  previews a print-ready sheet and downloads it as SVG or PNG. Saves write the
  whole floor plan plus the 3D snapshot; loading prefers the snapshot and clamps
  rooms into the current canvas so legacy projects stay visible.
- **Sunlight study** — in 3D, open **Visual Tools → Sunlight study** and switch
  it on to replace the studio lights with a sun positioned from a real date,
  local solar time and latitude. The sidebar reports sun altitude and azimuth;
  shadows sweep across the model, and **Animate the sunlight sweep** moves the
  sun through the day. The settings (off by default) persist with the scene but
  stay outside undo history.
- **Materials** — open **Materials** in the sidebar to search 28 bundled CC0 PBR
  sets by name or category (wood, brick, concrete, plaster, stone, tiles,
  wallpaper) with generated thumbnails. Pick a target (floor, ceiling, all walls
  or one cardinal wall) and click a material; only the small catalog JSON loads
  at first, and albedo/roughness/normal maps are requested when a surface uses
  them. Per-surface **texture scale** (0.05–20) and **rotation** (degrees) are
  saved with the surface. Legacy URL imports are rejected; only same-origin
  `/materials/` and `/textures/` paths survive load/save, and **Clear material**
  returns the surface to a plain colour.
- **Furniture** — the searchable, category-filtered furniture picker lists 19
  local GLB models (seating, tables, storage, beds and the four fixture kinds)
  with thumbnails, licences and correct real-world dimensions. Choosing an item
  enters placement mode: the ghost snaps to the room footprint (including
  concave polygons), Q/E rotates, G toggles grid snap, Enter or click places,
  Esc cancels. Recent choices are kept in the browser. Imported user `.glb`
  files and the built-in sample still work alongside the catalog.
- **Lighting mode** — open **Lighting mode** (in All tools or Visual tools) and
  enable it to replace the studio hemisphere/ambient/directional/spot fill
  with a dark scene lit only by placed fixtures and daylight through real wall
  and window openings. Fixtures (floor, table, ceiling pendant, wall sconce)
  have per-item on/off, intensity 0–200 and colour temperature 2200–6500 K;
  up to 8 active fixtures emit direct light and the first 3 cast shadows (extra
  fixtures still glow as bulbs). Exposure 0–3, tone mapping (ACES Filmic, AgX,
  Neutral), daylight intensity 0–8, daylight colour and time-of-day presets
  drive the look; the Sunlight study date/latitude controls are reused and its
  animation also runs in lighting mode. The lighting rig is a lazy chunk
  requested only after enabling; turning the mode off restores the studio
  renderer and exposure. Placement understands mount types: pendants sit at
  the ceiling, wall sconces snap to the nearest wall face facing inward, and
  table lamps sit on the highest furniture surface below them.
- **Design metrics** — the sidebar shows each room's floor area, wall length
  and a study cost estimate (floor rate per m² plus wall rate per metre, both
  editable along with the currency). Figures are measured from the real room
  outlines and update live from the store as rooms are resized, moved or
  renamed. Rates are saved with the project but stay outside undo history.
- **Editing conveniences** — Undo/Redo cover document edits within the current
  session (50 steps, with quick drags and typing bursts grouped into one step).
  Dragging a room into a neighbour never blocks with a dialog: the room slides
  along the free axis and settles flush against the neighbour. Blocked actions
  (overlaps, out-of-bounds furniture) appear as a dismissible toast over the
  canvas and in the sidebar instead of a modal. Every project, including a
  brand-new untitled one, autosaves 1.5 s after the last change; the header
  shows Saving…, Saved just now / Saved 2 min ago, Unsaved changes, Offline —
  will save when you reconnect, Save failed with a retry button, or Changed in
  another tab. When another tab or device saved the same project first, a
  dialog offers Keep mine, Save as a copy or Use the other copy instead of
  overwriting silently. Unsaved edits are also kept in IndexedDB, so reopening
  a project after a crash or a closed tab offers to restore them. `Ctrl/Cmd+S`
  saves, `Ctrl/Cmd+Z` undoes, `Ctrl/Cmd+Shift+Z` (or `Ctrl+Y`) redoes, and `?`
  opens Help on the shortcut tab. `Duplicate` copies the selected room into
  free adjacent space. **Dashboard** in the header saves any pending edits and
  then returns to the project list, in both 2D and 3D modes.

## Project layout

```
src/
  App.jsx                 public landing, lazy account/dashboard/editor routes
  pages/Editor/EditorRoute.jsx  lazy /app authentication and guest guard
  pages/                  Landing, Auth (Login/Register), Dashboard, Editor
  components/canvas/      Canvas2D (DOM/SVG planner), Canvas3D (R3F scene),
                          CanvasErrorBoundary, WebGL context recovery
  components/layout/      editor shell: header, sidebar panels, toolbar
  hooks/useDialogFocus.js focus trap, Escape close and focus restore for modals
  store/useSceneStore.ts  the single scene store (rooms, walls, furniture,
                          materials, UI mode) with persist + hydration merge
  scenes/Room.tsx         the 3D room, walls, openings and furniture renderer
  scenes/PbrMaterial.tsx  shared PBR texture/map loader with lazy image decode
  components/canvas/3d/   CatalogModel (local GLB furniture), LightingRig
                          (code-split fixture lights), SunLight, FurnitureModel
  components/layout/Sidebar/scene/  material/furniture pickers, lighting controls
  hooks/useAssetCatalog.js lazy catalog JSON fetching with retry
  firebase/               Firebase init and Firestore project helpers
  utils/                  floor-plan image analysis (sync + worker), polygon
                          geometry, openings, local material catalogue/sanitiser,
                          lighting fixtures/temperature maths,
                          sun-position and design-metric maths
public/materials/         28 bundled CC0 PBR materials (catalog, licences, maps)
public/furniture/         19 bundled GLB models (catalog, licences, thumbnails)
```

## Notable behaviour

- **Floor plan is the source of truth.** `floorPlan.rooms[]` is the only stored
  room geometry, and each room is a vertex polygon. Area, perimeter, overlap
  and furniture containment use the polygon utilities, so concave rooms behave
  correctly; legacy rectangles migrate to four-vertex polygons unchanged. The
  3D view centres on the selected room through the `useActiveRoom` selector and
  renders the remaining rooms around it, so there is no mirrored room copy that
  can drift out of sync. Persisted scene state migrates to version 12: older
  rooms gain their `type`, `color`, `notes` and `windows` defaults, v10
  rectangles gain vertex outlines, the obsolete `room` field is discarded, and
  saved geometry is preserved. Undo history, the dirty revision counters and
  in-progress drags are intentionally session-only and are not persisted.
- **Project documents round-trip completely.** Saves and loads go through
  `utils/projectSnapshot.js`, which encodes every scene field and type-checks
  it again on load, so opening or renaming one project cannot inherit another
  project's materials or overwrite newer cloud data. Cloud writes require the
  signed-in uid, reject documents above 900 KiB before any I/O, and replace the
  whole snapshot map so removed textures and models stay removed. Each save
  also compares the stored copy with the one the editor loaded; when another
  tab or device saved first the write is refused and the editor offers Keep
  mine, Save as a copy or Use the other copy. Dirty edits are mirrored to an
  IndexedDB draft so a closed tab can be restored on the next visit. Guest
  saves read the latest stored bytes on every change and report corrupt storage
  instead of pretending the list is empty.
- **2D plan layering.** An SVG layer draws room fills, door swings and window
  bands along polygon edges; transparent DOM buttons on top keep labels, resize
  and corner handles, keyboard access and hit targets. Furniture footprints are
  DOM buttons positioned in world coordinates and share selection with the 3D
  view.
- **Client-side plan export.** `buildPlanSvg` serializes the plan in metres
  (polygon rooms, doors, windows, furniture, title block, scale bar, north
  arrow); PNG export rasterizes that SVG through an image and a canvas capped at
  2400 px. Furniture rotation follows the same convention as the 3D scene, so
  the sheet matches the view. No network calls or extra dependencies.
- **Local PBR rendering.** Textures and models never come from a CDN. The
  material catalogue stores 1K source maps downsampled to ≤512 px (albedo JPEG,
  roughness and OpenGL-convention normal PNG, 128 px thumbnail) with full
  licence records in `public/materials/licenses.json`; the furniture catalogue
  has 19 GLBs (22 MB total) with provenance and attribution in
  `public/furniture/licenses.json`. Physical UVs are measured in metres and
  rotated before dividing by each material's tile size, so larger surfaces tile
  rather than stretch; rectangular and concave polygon surfaces (2D and 3D) use
  the same metre-based mapping. Images use `loading="lazy"`, and only the small
  catalog JSON is fetched at startup or when a picker opens.
- **Opt-in lighting renderer.** All studio lights live behind
  `lighting.enabled === false`; when enabled, `LightingRig` (a separate lazy
  chunk) creates at most 8 SpotLights and 3 shadow maps, warm/cool colours are
  derived from fixture temperature, and bulbs are positioned using the model's
  catalog mount and local bulb offset. SunLight uses the Sunlight-study solar
  position independent of whether the study is enabled, contributes zero below
  the horizon, and all rooms get an invisible polygon roof shadow blocker plus
  thick BoxGeometry walls so daylight enters only through openings. Lighting
  settings persist with the scene but are outside undo history.
- **3D wall openings.** `buildWallPieces` splits each wall into solid panels at
  door and window edges (unions overlaps, ignores out-of-bounds offsets), so
  the 3D room shows real openings. Each panel is a box carrying the room's
  `wallThickness` (clamped to 6–40 cm), so walls read as solid masonry from
  inside and outside; window panes and frames sit mid-wall.
- **Whole-plan 3D scene.** The 3D view renders every room in the plan, not just
  the selected one. The selected room is translated to the scene origin, so
  first-person movement, furniture placement and camera presets stay in
  room-local coordinates while the other rooms sit around it. Orbit and top
  presets scale with the distance to the farthest room corner, and wall planes
  are inset 4 mm per room so shared boundaries never z-fight.
- **Snapping is step-based.** The visible grid is 1 m, while room moves and
  resizes quantize to the configured snap step (0.1 m by default, 0.01 m when
  snapping is off). Legacy integer geometry is preserved during migration.
- **Startup code splitting.** Account pages, dashboard, the editor guard/editor
  and both editor canvases are lazy imports. The public landing does not initialize
  Firebase or fetch account/editor routes. Its procedural sample room loads only
  when the stage fits in view (or nearly fills a shorter viewport), after page load
  and an idle callback; resizing recalculates visibility until startup. It requests
  no model or texture assets. Editor-only CSS stays with the editor route.
- **Fonts.** Archivo, Bitter and IBM Plex Mono Latin WOFF2 files are self-hosted
  under `public/fonts`, with their SIL Open Font License files alongside them.
  Every face uses `font-display: swap`; only the hero's Archivo/Bitter faces are
  preloaded. No remote font stylesheet or cross-origin font connection is needed.
- **Crash containment.** Render errors from the canvases show a recovery panel,
  and a lost WebGL context offers a retry that rebuilds the renderer.
- **Theme coverage.** Light is the default for every visitor; dark is opt-in
  through the theme toggle and remembered per browser. Light uses warm
  stone-and-paper neutrals with a blueprint-slate accent; dark is a neutral
  slate-ink set (`#1a1f26` page, `#222933` surface, `#8fb5ca` accent) with no
  warm cast. The toggle applies to every page through one semantic token set in
  `index.css` (`--page-bg`, `--surface-bg`, `--action-bg`, `--focus-ring`, error
  and canvas tokens), so the landing, auth, dashboard, editor, dialogs, toasts
  and floor-plan overlays all follow the active theme.
  `scripts/contrast-check.mjs` verifies the token pairs in both themes.
- **Motion system.** Lightweight `framer-motion/m` components run beneath one
  strict `LazyMotion` with `domAnimation`, rather than pulling full motion
  components into the entry. One shared language (`src/motion/tokens.js`) drives
  the page: a crisp ease-out curve, small distances, no bounce, and transform/opacity
  only. On the landing page the hero lines rise into view, the sample room
  drifts toward the pointer and its sheet tilts in perspective, and a 2 px
  scroll-progress rule tracks the page. On wide screens the story track pins
  for three viewport heights and its import, correction and 3D sheets crossfade
  in place while the chapter list and progress rule follow; reduced-motion or
  narrow screens show the three sheets stacked instead. Sections reveal once
  when scrolled into view and hairline section rules draw with a CSS
  `animation-timeline: view()` where supported. Dashboard cards rise in with a
  55 ms stagger and lift on hover, dialogs enter with a short fade/scale, auth
  cards and the editor header/panel transition with the same curve, and buttons
  answer press with a 0.985 scale. Every entrance goes through
  `useReducedMotion`/`useMediaQuery`, the scroll progress bar, pinned story and
  pointer tilt are skipped when reduced motion is requested, and CSS disables
  hover and press transforms, so the page renders statically with zero running
  animations under `prefers-reduced-motion: reduce`.
- **Inclusive defaults.** Semantic text tokens keep every label, hint and
  status line at 4.5:1 or better in both themes, and no supporting text is
  smaller than 12 px. Primary controls on the landing page, auth screens,
  dashboard and editor are 44 px (canvas overlay toggles 36 px), every page has
  exactly one `h1` with no skipped heading levels, and the first Tab stop is a
  "Skip to main content" link that targets each page's `<main>` landmark.

## Known limitations

- Signed-in cloud saves have been exercised against the Firestore SDK offline
  (snapshot encoding, uid checks, size guard), but a live test-account round
  trip is still unverified in this environment; guest save/load is verified.
- The 3D view shows the whole plan but only the selected room is interactive;
  switch rooms from the 2D planner. Shared walls are drawn once per room (a few
  millimetres apart) rather than merged into one partition, and the ceiling
  hides interiors from above.
- Windows are no longer 2D-only: the 3D walls cut door and window openings and
  draw a frameless glazing pane inside a four-strip frame. Glazing is a single
  translucent pane (no openable sashes or reflections), and first-person
  collision remains wall-based, so only doors create pass-through gaps.
- Windows narrower than 1024 px show a notice rather than a compact layout; the
  notice includes a button back to the dashboard.
- Image import targets straight-down, high-contrast plans with dark walls and a
  light margin. Each room outline is traced from the free space, so alcoves,
  notches and angled walls survive import; the pixel staircase is simplified to
  straight edges, which smooths jogs smaller than a few pixels. Solid furniture
  blocks and text are treated as floor rather than walls. The correction screen
  draws the real outline, but dragging and resizing still work on each room's
  bounding box, and merging two rooms produces a rectangle. Labels are renamed
  manually. Large open-plan openings may remain connected, while skewed photos,
  furniture-heavy scans and faint walls need contrast adjustment or manual
  correction.
- Cloud projects are capped at a 900 KiB safe document size. Oversized plans
  (typically several imported GLB models) are refused before saving with an
  explanation; guest saving of the same project still works, and nothing is
  dropped silently.
- Initial static JavaScript is about 127.3 KiB gzip; the entry is about 398 kB raw
  / 128 kB gzip. Account/dashboard/editor routes are split out. `npm run check`
  enforces a 150 KiB aggregate initial static-JS budget from the build manifest,
  counts shared imports once, excludes lazy imports, and fails closed for an
  incomplete graph. Existing per-file budgets remain 300 KiB for the entry and
  270 KiB for the editor. The lazy 3D renderer chunk still produces Vite's 500 kB
  raw-size warning; desktop startup remains the main performance limitation.
- Plan export is a static paper-style sheet: no grid, rulers or selection, and
  always the light palette. PNG is capped at 2400 px on the long edge; use SVG
  for print scaling.
- Design metrics are a deliberately simple two-rate study estimate (floor area
  and wall perimeter); they are not a bill of quantities and exclude labour,
  openings and furniture.
- Undo history is capped at 50 steps and cleared on reload or project switch;
  it is not shared between tabs.
- Lighting mode is a real-time approximation, not a path tracer: sunlight is a
  single directional shadow map blocked by an invisible roof and solid walls;
  fixture lights are point-like shadowed spotlights aimed at the floor, with no
  global illumination, reflections or light probes, and only the first 8 active
  fixtures emit light (first 3 shadowed). The ceiling is hidden in orbit view and
  the roof blocker is invisible, so lighting beauty is best seen in first-person
  or from a low angle through windows.
- The bundled material library downsamples source maps to 512 px and the
  furniture catalogue totals about 22 MB; thumbnails load with the picker and
  full textures/GLBs stay lazy, so initial editor startup is unchanged but
  opening a project with many distinct materials/models downloads each asset once.
- `npm run build` transpiles TypeScript but does not type-check it; run
  `npm run typecheck` separately.

See `CHANGELOG.md` for the fix history and verification notes.
