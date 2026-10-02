# Sharp QT88 photo scene

Interactive Three.js reconstruction. Dimensions use metres; the reference camera and object placements are stored in `src/calibration.json`.

The bottom dock contains only **Camera** and **Presets**. Camera immediately starts WASD + mouse flight, exited with Esc. Presets opens its selection panel over the canvas without changing viewport dimensions. There is no camera menu. The recorder's physical keys retain transport and sound.

The former cinematic preset is now **Main**, the startup view. Its half-float postprocessing retains 2-sample antialiasing, depth-aware 24-tap DOF, restrained HDR bloom, ACES output, a small midtone curve, monochrome grain and a gentle vignette. Global saturation is gently reduced to 0.88 in its final film pass. Focus stays at 0.80 m from the camera with a ±0.08 m sharp band, without object tracking. Reciprocal-depth defocus strengthens the near foreground. A shared RGB depth pass supplies opaque surfaces; glass and steam are excluded from depth occlusion. Airborne dust remains disabled.

**1 · Blue / Orange** layers a painterly pass between ACES output and the existing grain/vignette. A variance-selected local paint filter simplifies details into six flat brightness bands in night-blue and orange palettes, broken ink marks, chalk highlights and subtle shadow hatching. Warm-lit regions use orange; cool-lit areas and shadows retain blue. Preset-local lifted shadow colours and a 0.78 gamma / 1.13 gain curve open the midtones while bounding the brightest band. DOF and its depth render are disabled in this preset. Stronger brush flattening, ink and chalk edges replace soft photographic transitions. The main view retains its original fixed-focus settings. Cached alternate cabinet geometry rounds the recorder silhouette; reversible prop transforms exaggerate its proportions, lamps, cup and tabletop cassette cases. Desk emitters follow their lamp while retaining intensity. Transport hierarchy and animations remain intact. Returning to the main view restores the original geometry and transforms. Targets and alternate geometry are reused across switches.

**2 · After Midnight** replaces the discarded risograph with an independent nocturnal gouache style. Five flat value planes use violet, dusty turquoise, rose and peach colours driven by the existing scene lighting. An edge-preserving four-region paint filter suppresses photographic surface detail. Selective coherent strokes drag silhouettes by 4–13 CSS pixels; unaffected contours stay legible. Broken violet linework and chalk accents replace blanket outlines. Bright neutral surfaces remain ivory white. Stable pigment texture and very slow colour breathing add a hand-painted character without dot grids or inversion. It retains original geometry and lens framing, disables DOF and film finish, and reuses restrained bloom. The main view and blue/orange preset keep their settings. This adds one full-screen pass without another scene or depth render.

The three additional paint presets reuse the same pass and render targets: **3 · Neon Drips** combines electric blue, fuchsia/coral and acid mint with wavy vertical paint trails reaching 42 CSS pixels; **4 · Moon Collage** uses sage, ochre and lilac with angular dragged contours, 7 × 5 pixel cut steps and displaced ink lips; **5 · Venus Dream** uses wine, peach and pistachio with rounded coherent displacement, curled brush strokes and twice-wide brush regions. The original After midnight uses style zero unchanged. Paint styles retain white surfaces and stay independent of the camera and main photographic settings. The eight-choice panel scrolls on short screens.

**6 · Black & White** and **7 · Sci-Fi · Teal & Orange** inherit the Main geometry, fixed DOF, bloom and vignette. Black & White converts the finished colour image to neutral luminance before adding monochrome grain; grain strength is 0.060 versus 0.021 in Main, with slightly larger 1.5 CSS-pixel grains. Sci-Fi separates cool lighting toward teal and warm lighting toward amber, adds restrained teal shadows and orange highlights, and increases film contrast while keeping black and bright neutral white endpoints. Grading is fused into the existing finish shader, with no additional render target or scene pass. Photographic switches preserve camera pose and projection; art passes and exaggerated shapes remain exclusive to their existing presets.


The deck glass probe uses narrow, segmented optical cards with lower HDR energy. A soft highlight shoulder preserves coloured reflection contrast at grazing angles without the broad white glare. Cassette inserts retain a stronger reflection than the external glazing. This affects only optical materials; lamp and coffee-steam bloom are unchanged.

## Run checks and build

```sh
npm ci
npm run build
npm test
```

The build writes a small hosted page to `dist/index.html`, its runtime to `dist/scene.js`, and the unchanged JPEGs to `dist/assets/`. A separate self-contained output is also generated. Both use the same scene assets and code. The hosted page is validated, flushed to a sibling file and atomically replaced; incomplete regeneration preserves the previous page. The build reads the finished HTML back and rejects empty hosted files. Every hosted file must stay below 4 MiB; tests verify complete HTML, parseable JavaScript and all referenced images. Verify the packaged entrypoint against the pushed commit before deploying.

Build-time project metrics remain recorded in `project-history.json` and the packaged metadata; the information panel is removed from the interface.

## Code boundaries

- `main.js`: startup and composition.
- `camera.js`, `fly-camera.js`: calibrated reset, orbit, inspection views, room boundaries and pointer-lock flight.
- `rendering.js`, `viewer-loop.js`: renderer, resolution budget, shadow invalidation, frame scheduling and context recovery.
- `scene-ui.js`, `diagnostics.js`: DOM interaction, inspection hooks and export.
- `objects.js`, `room.js`: scene composition and physical room/desk layout.
- `radio.js`, `cassette.js`, `cassette-case.js`: transport, cassette geometry and storage cases.
- `organic.js`, `lava-animation.js`, `lava-materials.js`: lamps, plant and the bounded wax field.
- `radio-cabinet.js`: bevelled hollow recorder housing, pierced covers, recessed battery door and connector sleeves.
- `deck-glass.js`: thin smoked glazing with Fresnel reflections, environment highlights and faint local surface haze, without an extra transmission render pass.
- `geometry.js`, `batching.js`, `materials.js`: shared resources, rigid batches and material factories.

Rigid details are batched within their owning prop or animated group. Interactive buttons and animated transforms retain their identities. Static local transforms are frozen after construction. Shadows refresh when doors or controls change, while decorative reel motion does not redraw the room's shadow map. Camera motion temporarily reduces pixel density; it recovers when the camera settles. The room walls remain present, and the camera/target stay at least 20 mm inside their planes.

Tests cover wall visibility, camera dragging/reset/boundaries, cassette volume and reel parenting, door/shadow updates, lava containment, steam independence, UI wiring and resolution recovery. The postprocessing regression test compiles and links the actual Three.js-expanded GLSL with a native GLES3 context, including engine-provided declarations. It skips only when that native compiler is unavailable.

CPU timings and visible-mesh counts from the local verification are workload indicators; they are not browser FPS measurements.

The viewer owns one world-transform update before reflection and main rendering; the renderer does not repeat the full scene walk. The fixed lava pool is cached as its original Float32 field, and body kernels reuse squared axis distances. Position and normal uploads contain every current wax vertex without transmitting unused capacity. Geometry resolution, render resolution, shadow sizes and reflection cadence are unchanged. The reflection pass is skipped when no affected wood can appear in the current frustum, and resumes immediately when it returns. Finished musical voices disconnect their private audio nodes. Camera input reuses scratch vectors; UI nodes are cached and unchanged labels are not rewritten.

Auxiliary renders restore the caller's target, cube face, mip level, viewport, scissor, clear colour and shadow state, including failure paths. Failed or non-finite reflection captures are invalidated; the main frame continues with its ordinary material reflections. Mirror sampling fades at texture boundaries and is disabled within 2 mm of the tabletop. The wood normal perturbation keeps the original normal when its derivative basis degenerates. Shader and reflection failures are retained in a bounded diagnostic log instead of reporting an unconditional empty errors array. Native regression checks compile the wood, mirror wood and deck glass shaders as well as postprocessing, and exercise 216 camera poses and injected capture failures.

Repeated inscriptions share identical full-resolution canvas images while retaining separate materials, ordering and geometry. The local inventory dropped from 149 mapped textures to 111, saving 13,078,528 bytes of uncompressed base-level image data; this is not a GPU-memory or FPS measurement. Wood grain terms are reused within the fragment shader. The fixed 24-tap focus kernel precomputes offsets and weights instead of repeating trigonometry and exponentials per pixel. Native shader rendering against the previous focus implementation differed by only 0.000202 on average in 8-bit RGB in the verification frame. All paint palettes and edge treatments retain their settings.

The scene fits above the compact two-button dock. **Camera** requests native pointer lock directly from the click and starts flight only when the browser confirms the lock. The cursor is hidden and its movement is confined to the scene until Esc. Denied, unavailable, cancelled or timed-out requests leave orbit usable and show the reason; there is no unconfined relative-mouse fallback. Late locks after cancellation are released. W/S move along the viewing direction, A/D strafe, and Shift increases speed from 0.65 to 1.6 m/s. Mouse look and movement use time-based smoothing; diagonal movement keeps the same speed. Esc, browser unlock or window focus loss releases the cursor and clears held keys. The dock is inert during flight. Orbit resumes from the current camera pose.


The desk props are authored in `desk-clutter.js`; the pencil sketch, notebook and book covers are generated in `desk-art.js`. The three Turbo car inserts and two Donald Duck comic inserts use packaged reference scans credited in `public/asset-credits.md`. Object inscriptions are in English. Their dimensions and placement bounds use metres, including the desk area outside the photograph. All three notebooks form one pile with separate support heights.

Transport rows follow QT88 reference photographs: playback deck A has PLAY, REWIND, F.FWD, STOP/EJECT, PAUSE; recording deck B adds RECORD before PLAY. Keys latch 4 mm into their recess, PAUSE retains the operating key, and STOP/EJECT stops an active transport before a second press opens it. Each deck has its own mechanism state. The black normal-bias and light-grey high-bias cassettes use distinct shells and labels; their rotating bobbins have one continuous moulded body, six integral drive teeth and three large solid sectors separated by shallow surface relief. There are no perforations outside the central drive aperture.

`light-effects.js` replaces drawn streaks with a 640 × 480 planar reflection of the actual room. It updates at 20 Hz while resting and at most 30 Hz while orbiting, with a rough lacquer filter and dielectric Fresnel falloff. The reflection pass uses a separate wood material to prevent sampling its own render target. Rectangular emitters stay at the cassette bays and the downward-facing desk bulb. Low-energy omnidirectional wall fills approximate coloured bounce without one-sided emitter planes cutting the room. They do not cast shadows. The desk lamp's PCF shadow map is cached at 4096², capped by the GPU limit; moving doors invalidate it. Doors use an analytic critically damped spring, retaining velocity on reversal.

Each cassette bay has a narrow front diffuser behind the door glass and a weaker rear emitter. Their combined emitting power is lower than the former broad front light, and the warmer diffuse fill retains shell and reel contrast. Physical status lenses remain visible when unlit; the added signal and recording indicators follow transport state. Top, rear and side ventilation openings pierce separate moulded covers, with liners recessed inside the cabinet.
