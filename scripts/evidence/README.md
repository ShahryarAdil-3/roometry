# Evidence scripts (report freeze)

Scripts used for the measured evidence in the final report, frozen at commit `64c12ab` on branch `fyp-improvements` (3 December 2026). They run against the production bundle, not the dev server, unless a line says otherwise. Every script prints JSON to stdout; redirect it if you want to keep a copy.

Start the preview server in another terminal first:

```bash
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

`perf-measure.mjs` also probes the dev server at `127.0.0.1:5174`; start `npm run dev -- --host 127.0.0.1 --port 5174` if you need that half of the data.

| Script | What it measures | Number in the report | Command |
|---|---|---|---|
| `report-shots.mjs` | Captures the ten implemented screens (Figures 5.1--5.10) from the dev server at `127.0.0.1:5173`, seeding two dashboard projects and an imported plan. Its 5.5 and 5.8 were superseded at the freeze by the recaptures from `capture-evidence.mjs`. | Figures 5.1--5.10 | `node scripts/evidence/report-shots.mjs`, with `npm run dev -- --host 127.0.0.1 --port 5173` running |
| `capture-evidence.mjs` | Re-captures Figure 5.5 (planner with corner handles) and Figure 5.8 (3D orbit with shadows and sunlight controls) at 1440x1000, device scale factor 2. Writes the PNGs straight into `D:/UNI/Final Year Project/FYP_Report/FYP/figures` (path is set at the top of the script). | Figures 5.5 and 5.8 | `node scripts/evidence/capture-evidence.mjs` |
| `perf-measure.mjs` | First-load navigation timings (DOMContentLoaded, load, transfer sizes) and a first 3D frame-rate pass on the seeded three-room, eleven-object project. | Section 6.4.2: DOMContentLoaded 510.7--601.3 ms, load 512.8--604.0 ms, initial transfer 262,763 B | `node scripts/evidence/perf-measure.mjs --headed` |
| `perf-extra.mjs` | WebGL renderer string and a short control frame-rate probe, used to confirm the GPU behind the headed runs and the software renderer behind the headless ones. | Section 6.4 opening: ANGLE Intel Iris Xe Direct3D 11 | `node scripts/evidence/perf-extra.mjs --headed` |
| `perf-final.mjs` | Single-page probe: ten seconds of `requestAnimationFrame` in the 3D view under studio light and ten with the sunlight study on, recording page visibility and focus so throttling cannot be mistaken for rendering cost. | Section 6.4.3 and Table 6.9: 58.70/58.21 and 58.20/57.30 fps, lowest one-second averages 54.0/53.1 and 53.1/53.0 | `node scripts/evidence/perf-final.mjs --headed` |

Frame-rate numbers require hardware-accelerated WebGL, so the two `perf-*` measurements must be run with `--headed`. Headless Chromium falls back to the SwiftShader software rasteriser (about 1--2 fps on the seeded scene); those figures describe software rendering, not the application, and appear in the report only as such. The scripts include flags that disable background and occlusion throttling; keep them, or the browser may pause rendering and report a false result.
