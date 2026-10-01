# Sharp QT88 photo scene

Interactive Three.js reconstruction. Dimensions use metres; the reference camera and object placements are stored in `src/calibration.json`.

The bottom **По умолчанию / Пресет 1** buttons switch presentation without moving the camera. Default starts with the previous direct ACES render and original 180 dust particles. Preset 1 lazily creates half-float postprocessing with 2-sample antialiasing: a depth-aware 24-tap moderate DOF, restrained HDR bloom, the existing ACES output, a small midtone curve, visible monochrome grain and a gentle vignette. All lights, wall colours and geometry remain unchanged. Focus distance follows the recorder in camera space; a dedicated recorder mask keeps its body, antenna and opening doors sharp at every angle. RGB depth and the recorder mask share one offscreen pass; clear glass, steam and dust are excluded from depth occlusion. Preset air uses 2200 varied soft motes in one GPU draw after DOF, with smooth value-noise drift, gradual lifetimes, coloured illumination and its own depth-based occlusion and defocus. Only a time uniform changes; no particle positions are uploaded each frame. Switching back restores the original dust layer. Render targets follow the existing dynamic pixel budget and are reused across switches.

The deck glass probe uses narrow, segmented optical cards with lower HDR energy. A soft highlight shoulder preserves coloured reflection contrast at grazing angles without the broad white glare. Cassette inserts retain a stronger reflection than the external glazing. This affects only optical materials; lamp and coffee-steam bloom are unchanged.

## Run checks and build

```sh
npm ci
npm test
npm run build
```

The build writes a small hosted page to `dist/index.html`, its runtime to `dist/scene.js`, and the unchanged JPEGs to `dist/assets/`. A separate self-contained output is also generated. Both use the same scene assets and code. Every hosted file must stay below 4 MiB; tests verify complete HTML, parseable JavaScript and all referenced images to prevent a truncated page from remaining at the loading screen.

The bottom **Информация** button toggles small project statistics in the top-right corner. `project-history.json` records the number of user project requests from the first prompt, including questions and clarifications; update this count when incorporating another request. Unavailable compute-time and token statistics are omitted. The user identifies the model as GPT-6.1 Sol with XHigh reasoning and provides the subscription allocation assumptions: $20 monthly, four weekly allowances, 50% of one allowance used. The displayed approximate cost is $20 / 4 * 0.5 = $2.50, a share of subscription cost rather than a billed usage amount. `tools/project-metrics.mjs` measures source files, packaged assets and deployment at build time, excluding dependencies, git data and temporary files. Physical code lines include comments and blank lines in app sources, tests and tools, excluding generated bundles. The saved-version count includes the source revision being published when there are pending source changes. Esc closes the panel outside camera flight.

## Code boundaries

- `main.js`: startup and composition.
- `camera.js`, `fly-camera.js`: calibrated reset, orbit, inspection views, room boundaries and pointer-lock flight.
- `rendering.js`, `viewer-loop.js`: renderer, resolution budget, shadow invalidation, frame scheduling and context recovery.
- `scene-ui.js`, `diagnostics.js`: DOM interaction, inspection hooks and export.
- `objects.js`, `room.js`: scene composition and physical room/desk layout.
- `radio.js`, `cassette.js`, `cassette-case.js`: transport, cassette geometry and storage cases.
- `organic.js`, `lava-animation.js`, `lava-materials.js`: lamps, plant, dust and the bounded wax field.
- `radio-cabinet.js`: bevelled hollow recorder housing, pierced covers, recessed battery door and connector sleeves.
- `deck-glass.js`: thin smoked glazing with Fresnel reflections, environment highlights and faint local surface haze, without an extra transmission render pass.
- `geometry.js`, `batching.js`, `materials.js`: shared resources, rigid batches and material factories.

Rigid details are batched within their owning prop or animated group. Interactive buttons and animated transforms retain their identities. Static local transforms are frozen after construction. Shadows refresh when doors or controls change, while decorative reel motion does not redraw the room's shadow map. Camera motion temporarily reduces pixel density; it recovers when the camera settles. The room walls remain present, and the camera/target stay at least 20 mm inside their planes.

Tests cover wall visibility, camera dragging/reset/boundaries, cassette volume and reel parenting, door/shadow updates, lava containment, steam independence, UI wiring and resolution recovery. CPU timings and visible-mesh counts from the local verification are workload indicators; they are not browser FPS measurements.

The viewer owns one world-transform update before reflection and main rendering; the renderer does not repeat the full scene walk. The fixed lava pool is cached as its original Float32 field, and body kernels reuse squared axis distances. Position and normal uploads contain every current wax vertex without transmitting unused capacity. Geometry resolution, shader code, render resolution, shadows and reflection cadence are unchanged. The reflection pass is skipped only when no affected wood can appear in the current frustum, and resumes immediately when it returns. Finished musical voices disconnect their private audio nodes. Camera input reuses scratch vectors; UI nodes are cached and unchanged labels are not rewritten.

All controls and settings are visible in the bottom dock, with the scene fitted above its measured height. Its **WASD + mouse** button enters flight immediately, then requests native pointer lock. If the browser refuses or does not support lock, hidden-cursor relative mouse input continues working; holding the pointer within 24 pixels of a window edge continues turning. The request cannot freeze the camera while pending. W/S move along the viewing direction, A/D strafe, and Shift increases speed from 0.65 to 1.6 m/s. Mouse look and movement use time-based smoothing; diagonal movement keeps the same speed. Esc, loss of native pointer lock or window focus releases the cursor and clears held keys. The dock remains visible but inert during flight. Menu shortcuts and cassette clicks are isolated. Orbit resumes from the current camera pose; calibrated reset and inspection views remain available after exiting.

The desk props are authored in `desk-clutter.js`; the pencil sketch, notebook and book covers are generated in `desk-art.js`. The three Turbo car inserts and two Donald Duck comic inserts use packaged reference scans credited in `public/asset-credits.md`. Object inscriptions are in English. Their dimensions and placement bounds use metres, including the desk area outside the photograph. All three notebooks form one pile with separate support heights.

Transport rows follow QT88 reference photographs: playback deck A has PLAY, REWIND, F.FWD, STOP/EJECT, PAUSE; recording deck B adds RECORD before PLAY. Keys latch 4 mm into their recess, PAUSE retains the operating key, and STOP/EJECT stops an active transport before a second press opens it. Each deck has its own mechanism state. The black normal-bias and light-grey high-bias cassettes use distinct shells and labels; their rotating bobbins have one continuous moulded body, six integral drive teeth and three large solid sectors separated by shallow surface relief. There are no perforations outside the central drive aperture.

`light-effects.js` replaces drawn streaks with a 640 × 480 planar reflection of the actual room. It updates at 20 Hz while resting and at most 30 Hz while orbiting, with a rough lacquer filter and dielectric Fresnel falloff. The reflection pass uses a separate wood material to prevent sampling its own render target. Rectangular emitters stay at the cassette bays and the downward-facing desk bulb. Low-energy omnidirectional wall fills approximate coloured bounce without one-sided emitter planes cutting the room. They do not cast shadows. The desk lamp's PCF shadow map is cached at 4096², capped by the GPU limit; moving doors invalidate it. Doors use an analytic critically damped spring, retaining velocity on reversal.

Each cassette bay has a narrow front diffuser behind the door glass and a weaker rear emitter. Their combined emitting power is lower than the former broad front light, and the warmer diffuse fill retains shell and reel contrast. Physical status lenses remain visible when unlit; the added signal and recording indicators follow transport state. Top, rear and side ventilation openings pierce separate moulded covers, with liners recessed inside the cabinet.
