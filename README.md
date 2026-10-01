# Sharp QT88 photo scene

Interactive Three.js reconstruction. Dimensions use metres; the reference camera and object placements are stored in `src/calibration.json`.

## Run checks and build

```sh
npm ci
npm test
npm run build
```

The build writes the self-contained scene to `dist/index.html` and the standalone output. Both use the same assets and bundle.

## Code boundaries

- `main.js`: startup and composition.
- `camera.js`: calibrated reset, orbit, inspection views and room boundaries.
- `rendering.js`, `viewer-loop.js`: renderer, resolution budget, shadow invalidation, frame scheduling and context recovery.
- `scene-ui.js`, `diagnostics.js`: DOM interaction, inspection hooks and export.
- `objects.js`, `room.js`: scene composition and physical room/desk layout.
- `radio.js`, `cassette.js`, `cassette-case.js`: transport, cassette geometry and storage cases.
- `organic.js`, `lava-animation.js`, `lava-materials.js`: lamps, plant, dust and the bounded wax field.
- `geometry.js`, `batching.js`, `materials.js`: shared resources, rigid batches and material factories.

Rigid details are batched within their owning prop or animated group. Interactive buttons and animated transforms retain their identities. Static local transforms are frozen after construction. Shadows refresh when doors or controls change, while decorative reel motion does not redraw the room's shadow map. Camera motion temporarily reduces pixel density; it recovers when the camera settles. The room walls remain present, and the camera/target stay at least 20 mm inside their planes.

Tests cover wall visibility, camera dragging/reset/boundaries, cassette volume and reel parenting, door/shadow updates, lava containment, steam independence, UI wiring and resolution recovery. CPU timings and visible-mesh counts from the local verification are workload indicators; they are not browser FPS measurements.

The desk props are authored in `desk-clutter.js`; all printed artwork and the pencil sketch are generated in `desk-art.js`. Their dimensions and placement bounds use metres, including the desk area outside the photograph. The two stacked notebooks have separate support heights.

`light-effects.js` replaces drawn streaks with a 640 × 480 planar reflection of the actual room. It updates at 20 Hz while resting and at most 30 Hz while orbiting, with a rough lacquer filter and dielectric Fresnel falloff. The reflection pass uses a separate wood material to prevent sampling its own render target. Rectangular emitters illuminate the cassette bays and wall washes. The desk lamp's PCF shadow map is cached at 4096², capped by the GPU limit; moving doors invalidate it. Doors use an analytic critically damped spring, retaining velocity on reversal.
