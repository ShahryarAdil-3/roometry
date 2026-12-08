# Roometry roadmap

Current release: **v0.8.1** (milestone M15, commit `7ded3bb`, 2026-12-04).
This document plans the next versions, what each one improves, and what
"done" means. It is written so a non-technical reader can follow the "What
you will notice" lines, while the checklists stay concrete enough to build
from.

## How versions work

- Commit messages keep their milestone names (`M16 …`). Each **release** gets
  a version number and a git tag (`v0.9.0`), and the two are linked in
  `CHANGELOG.md` (for example: "M16–M18 → v0.9.0").
- **MINOR** versions (`0.9.0`, `0.10.0`) add user-facing features or change
  behaviour. **PATCH** versions (`0.9.1`) fix bugs only. **1.0.0** means the
  data format, saved projects and main workflows are stable.
- Every release must pass the checklist at the end of this file. No release
  is tagged with failing tests, lint, typecheck or build.
- Effort sizes assume one part-time solo developer and exclude report
  writing: **S** ≤ 3 focused days · **M** 1–2 weeks · **L** 3–6 weeks ·
  **XL** 6+ weeks.

## Where the product stands at v0.8.1

**Working and verified:** 2D polygon planning, whole-plan 3D view, door and
window openings, furniture placement, sunlight study, photo-to-plan import,
SVG/PNG export, guest and signed-in saves, design metrics, dark mode, guided
help and a 152-test regression suite with a UI-guideline audit.

**Main gaps, in priority order:**

1. Signed-in cloud saving has never been exercised against a live Firebase
   project, so it is the least proven part of the app.
2. A brand-new project must be saved once before autosave protects it.
3. Save failures (offline, quota, conflict in another tab) are not explained.
4. The editor is desktop-only and the 3D view is view-only.
5. Everyday planning tools are thin: no templates, furniture search, measuring
   or multi-select.

## Priority rules

1. **Trust first.** Never lose a user's work; make saving visible and
   recoverable before adding features.
2. **Remove friction.** Fix steps that confuse first-time users.
3. **Then new capability.** Add features only on a reliable core.
4. **Polish last.** Motion, spacing and copy improvements ride along with
   the release they belong to.

## Roadmap at a glance

| Version | Name | Focus | Size |
| --- | --- | --- | --- |
| v0.9.0 | Solid Ground | Cloud save proven, autosave and recovery, performance budget | M+ |
| v0.9.1 | Patch | Bugs reported after v0.9.0 only | S |
| v0.10.0 | Everyday Planner | Templates, furniture finder, measuring, export options, guided tour | L |
| v0.11.0 | Share & Present | Read-only links, PDF pack, account basics, presentation mode | L |
| v0.12.0 | Smarter Import | Deskew/OCR import assistant, material and lighting presets | L |
| v0.13.0 | Multi-floor | Floors, stairs, merged walls, ceiling toggle, 3D room picking | XL |
| v1.0.0 | Release | Stability freeze, full accessibility audit, data guarantees | M+ |

---

## v0.9.0 — "Solid Ground" (next)

**Goal:** make saving worth trusting and keep the app fast as it grows.

**What you will notice:** a new project is protected from the first second;
the save badge tells the truth ("Saved 12s ago", "Offline — stored on this
device", "Retrying"); a crash or closed tab offers to restore your work; the
app starts as quickly as today even after new features land.

Work items:

1. **Prove cloud saving end to end (L).**
   Run auth and Firestore against the Firebase Emulator Suite in
   `npm test`, then one manual smoke run with a real test account: sign in,
   create, edit, reload in a second browser profile, rename, delete.
   Acceptance: emulator tests pass offline in CI; the manual smoke steps are
   recorded in README. This closes the biggest verification gap.
2. **Autosave brand-new projects (M).**
   The first change creates an "Untitled room" record, so autosave protects it
   immediately; the name can be changed at any time.
   Acceptance: change a wall, close the tab after one second, reopen — the
   change is there and the dashboard lists the draft.
3. **Honest save states (M).**
   Replace the two-state saved/dirty pill with Saving, Saved (relative time),
   Retrying (attempt count), Offline (changes stored locally) and Cannot save
   (plain reason + fix). Retry automatically when the connection returns.
   Acceptance: killing the network mid-save shows a clear message, and
   reconnecting saves without user action.
4. **Two-tab conflict safety (M).**
   Before a cloud write, compare the stored `updatedAt`; if another tab or
   device saved first, offer "Keep mine", "Use the other copy" or "Save as a
   copy". Acceptance: two tabs editing the same project never silently
   overwrite each other.
5. **Crash safety net (M).**
   Keep the dirty snapshot in IndexedDB; if the app closes unexpectedly, offer
   Restore on the next visit. Acceptance: force-quitting mid-drag produces a
   restore prompt with the work intact.
6. **Performance budget in CI (S).**
   Fail the build when the entry bundle exceeds 300 kB gzip or the editor
   chunk exceeds 270 kB gzip (current: 273 kB and 132 kB). Keep three.js
   strictly on demand. Acceptance: budget check runs in `npm run check`.
7. **Finish accessibility loose ends (S/M).**
   Canvas overlay toggles from 36 to 44 px, keyboard path for placing and
   rotating furniture, a dark-theme focus-visible pass, and reduced-motion
   respect for editor panel animations. Acceptance: new cases in
   `tests/ui-guidelines.spec.ts` cover each item.
8. **Release hygiene (S).**
   Set `package.json` to 0.9.0, tag `v0.9.0`, write the CHANGELOG entry and add
   a "Supported browsers" section to README.

**New tests:** `save-lifecycle.spec.ts`, `cloud-emulator.spec.ts`,
`crash-recovery.spec.ts`, plus the accessibility additions.

---

## v0.9.1 — patch

Only fixes for bugs found in the first days of v0.9.0. No new features, no
layout changes. Keep this release small; it is the proof that patch releases
can ship in a day.

---

## v0.10.0 — "Everyday Planner"

**Goal:** make Roometry pleasant for a weekly user, not just a first try.

**What you will notice:** start from a ready-made layout instead of a blank
canvas; find furniture by typing; measure without drawing a custom room;
export a plan with a grid and your own scale; a short spotlight tour explains
each area the first time you open it.

Work items:

1. **Templates and a sample project (M).** Three or four starter layouts
   (studio, one-bedroom, L-shaped living room) plus a read-only example in the
   guest workspace. Acceptance: creating from a template produces a named,
   editable project in one click.
2. **Furniture finder (M).** Search field, category chips, recent and
   favourite items; show footprint dimensions in the picker. Acceptance:
   typing three letters finds the matching bench; favourites survive reload.
3. **Editing ergonomics (M/L).** Multi-select with shift-click, copy/paste,
   align and distribute, a temporary measuring tool, and a toggle for room
   area and wall-length labels in the 2D plan.
4. **Export options (M).** Paper size and orientation, grid and ruler toggle,
   custom scale, and a real PDF export instead of PNG-upcaling.
5. **Guided tour and what's new (S/M).** Spotlight steps for the first three
   actions, contextual hints when a panel opens empty, and a small "What's
   new" panel after an update.
6. **Shortcut cheat sheet (S).** A printable one-page list, reachable from the
   Help dialog.
7. **Empty and error states (S).** Every list gets a useful empty state with
   one action; destructive actions get confirmations or undo toasts.

**New tests:** template creation, furniture search and favourites, export
options, tour dismissal persistence.

---

## v0.11.0 — "Share & Present"

**Goal:** let people show a plan without giving away the editor.

**What you will notice:** send a link that opens a read-only plan in 2D and
3D; download a printable presentation pack; reset your password; delete your
account and its data when you want to.

Work items:

1. **Read-only share links (L).** Tokenised link with optional expiry and a
   revoke button, backed by tightened Firestore rules; public viewer page with
   no sign-in. Acceptance: a revoked or expired link stops working; the
   viewer cannot write.
2. **Presentation pack (M).** Multi-page PDF: cover, plan sheet, 3D stills,
   room schedule. One click, no third-party service.
3. **Account basics (M).** Password reset, email verification, delete account
   with data removal, and a JSON export of all saved projects.
4. **Presentation mode (M).** Hide all chrome, step through bookmarked camera
   positions, and show area and cost callouts while presenting.
5. **Comments or pins (stretch, M).** Numbered notes anchored to plan
   positions, visible in the share link.

**Dependency:** share links are the first feature with a security surface;
schedule a rules review before release.

---

## v0.12.0 — "Smarter Import"

**Goal:** make photo import work on real photos, not just clean scans.

**What you will notice:** straighten a skewed photo before analysis; let the
app suggest contrast; room names are detected; sensible material and lighting
presets are one click away.

Work items:

1. **Import assistant (L).** Crop, rotate and deskew, an automatic contrast
   preview, and a "try again with adjusted contrast" loop on the correction
   screen.
2. **Label detection (M).** OCR room names from the plan and pre-fill them;
   always editable.
3. **Material and lighting presets (M).** Named palettes (oak and linen,
   white and grey, dark walnut) and sun presets (morning, noon, golden hour).
4. **Rule-based starter sets (M).** "Furnish this bedroom" suggestions that
   place a bed, wardrobe and bedside table the user can move or undo.
5. **Shared-wall merge and ceiling toggle (M).** One wall between rooms in
   3D, plus a see-through ceiling so a whole plan reads from above.

---

## v0.13.0 — "Multi-floor"

**Goal:** support homes and offices on more than one level.

**What you will notice:** add a floor, draw each level separately, connect
levels with stairs, and export or present floor by floor.

Work items:

1. **Floors data model and switcher (L).** Migrate saved projects to a
   floors-aware schema with automatic migration of single-floor documents.
2. **Stairs and voids (M/L).** A stair object linking levels; void openings
   in upper floors.
3. **Merged walls and room picking in 3D (M).** Select rooms directly in 3D;
   draw shared partitions once.
4. **Large-plan performance (M).** Virtualise furniture lists and test a
   100-room plan at interactive frame rates.
5. **Per-floor export and presentation (S).**

---

## v1.0.0 — "Release"

**Goal:** freeze the format and prove the product, not add features.

Work items:

1. **Stability freeze** two weeks before release: fixes only.
2. **Full WCAG 2.2 AA audit** with a screen reader (NVDA or VoiceOver) and a
   200% zoom pass on every page.
3. **Browser matrix**: Chrome, Edge, Firefox and Safari, documented with
   known differences (WebGL limits, file handling).
4. **Data guarantees**: documented scene-schema policy, automatic migrations,
   project JSON import/export as the escape hatch.
5. **Legal and account hygiene**: privacy policy, terms, data deletion.
6. **Documentation**: user guide, troubleshooting page, updated README and
   architecture notes.
7. **Release candidate and rollback plan**: tag `v1.0.0-rc.1`, run the full
   checklist twice, keep the previous tag deployable.

---

## Beyond 1.0 (ideas only)

Real-time collaboration on a plan, a mobile viewer app, an AI design copilot,
a furniture/plugin catalogue, cloud-rendered stills, and DXF export for CAD
users. None of these belong before the core is proven.

## Deliberately out of scope

VR walkthroughs, a photorealistic offline renderer, native mobile apps, and
structural-engineering calculations. They would multiply cost without serving
the "plan a room in minutes" promise.

## Release checklist (every version)

- [ ] `npm run lint`, `npm run typecheck`, `npm run build`, full Playwright
- [ ] Manual smoke: create → edit → save → reload → 3D → export → dark mode
- [ ] Keyboard-only pass and 200% zoom pass on the changed screens
- [ ] CHANGELOG entry (`vX.Y.Z — name`) and README sync
- [ ] `package.json` version bumped
- [ ] Tag `vX.Y.Z`, push the tag, confirm `origin` matches
- [ ] Roadmap rows marked done, next version scoped

## What only you can provide

Some verification needs accounts or hardware I cannot supply:

- a disposable Firebase test project (or permission to run the Emulator Suite)
- one real Safari or Firefox machine for the browser matrix
- three or four real floor-plan photos, including a skewed one, for the
  import assistant
- a short screen-reader session for the v1.0 accessibility audit

## Suggested next ten working sessions

1. Firebase Emulator setup and cloud save tests
2. Save-state UI and offline retry
3. Autosave for brand-new projects
4. Two-tab conflict handling
5. Crash restore snapshot
6. Bundle budget in the build
7. Accessibility loose ends and tests
8. v0.9.0 release: docs, version, tag
9. Templates and sample project
10. Furniture finder
