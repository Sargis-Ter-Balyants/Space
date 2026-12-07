# Asterism Studio

Asterism Studio is an interactive procedural universe creator. Explore cinematic space scenes, compose independently moving parallax layers, and export your work as a high-resolution still or an editable scene.

![Asterism Studio showing Purple Nebula on desktop](docs/screenshots/studio-desktop.jpg)

## Run locally

Use Node.js 20.19+ on the 20.x line, 22.13+ on the 22.x line, or 24+. A currently supported Node.js LTS release is suitable for hosting.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Canvas, scene files, and saves run in the browser. There are no runtime dependencies, external artwork requests, environment variables, or backend services.

## Explore and create

| Scene                | Composition                                                       |
| -------------------- | ----------------------------------------------------------------- |
| Deep Space           | A sparse indigo starfield and a distant spiral galaxy             |
| Milky Way            | A tilted stellar band with warm highlights and dark dust lanes    |
| Purple Nebula        | Violet gas filaments, an eclipsed planet, and a rocky moon        |
| Interstellar Journey | A cyan nebula, a ringed gas giant, and an ice moon                |
| Solar System         | A warm star and a stylized arrangement of rocky and ringed worlds |
| Black Hole           | An orange accretion disk and arcs that suggest light bending      |
| Cosmic Dust          | Copper and rose clouds with a broad dust swirl                    |
| Hyperspace           | A blue corridor with radially projected stars and motion streaks  |

- **Scene** controls include the seed, density, depth, brightness, glow, twinkling, nebula intensity, background colors, camera speed, parallax, meteor frequency, and graphics quality.
- **Layers** are listed from front to back. Add stars, dust, nebulae, planets, or meteors at either end. Rename, hide, reorder, duplicate, remove, or reset a layer. The selected layer shows applicable appearance and movement controls. Particle layers expose count, fractional radii, colors, glow, blur, and opacity. The canvas updates live.
- **Camera** modes include automatic drift, pointer parallax, manual pan, and fly-through. Drag or swipe the canvas to pan in any mode. Scroll, pinch, or use the zoom buttons to change magnification. The eye button hides the editor and labels. The expand button enters native fullscreen where the browser permits it.
- **Keyboard** controls on the focused canvas include arrow keys to pan, `+` and `-` to zoom, `0` to reset, and `Space` to pause or resume. Press `Escape` to leave the distraction-free view. The editor tabs use the arrow keys, Home, and End.
- **Motion** honors the browser's reduced-motion preference. Advanced settings can also turn off automatic animation or lower intensity. Low intensity dims the scene, slows automatic motion, and suppresses meteors, twinkling, and flight streaks.
- **Save scene** keeps a named snapshot in this browser. Draft changes restore on reload. **My scenes** opens or deletes snapshots and imports JSON. **Export** produces versioned JSON or a canvas-only PNG with a 3840-pixel long edge. PNG uses the current camera and viewport aspect ratio. JSON preserves configurable scene settings, seed, and layer IDs. Camera position and playback time are session state.

## How it works

| Module                                            | Responsibility                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `src/config.ts`, `src/presets.ts`                 | Typed scene schema, parameter bounds, stable layer IDs, and eight authored compositions                  |
| `src/generation.ts`, `src/backdrop.ts`            | Seeded particle fields, multiscale noise, planet shading, galaxy sampling, and cached texture generation |
| `src/motion.ts`, `src/input.ts`                   | Time-based camera damping and flight, entity bounds, input and gesture handling                          |
| `src/renderer.ts`, `src/engine.ts`                | Layer compositing, caches, one animation scheduler, resize and visibility handling, and PNG export       |
| `src/main.ts`, `src/ui.ts`, `src/layer-editor.ts` | Responsive studio, editor, control bindings, and feedback                                                |
| `src/storage.ts`                                  | Versioned browser storage, import validation, and downloads                                              |

A seed and stable layer ID determine each particle stream. Fractional radii use a continuous distribution biased toward smaller stars. Color weights favor pale blues and whites, with some warmer stars. Seeded, domain-warped noise builds the cloud filaments. Sphere shading combines a directional light with noise, banding, and a colored rim. Depth and layer speed drive independent parallax. Meteors follow bounded lifecycles and fade smoothly as they cross the field.

Canvas 2D was selected after evaluating three approaches. Cached Canvas 2D textures keep the per-frame path small, use browser-native compositing, and share the renderer with PNG export. WebGL could move particle projection and noise to GPU shaders, with added shader, context-recovery, and export work. A WebGL and Canvas hybrid would add a second rendering path and compositing overhead. The measured presets run at the tested browser's refresh cadence, so this implementation uses Canvas 2D throughout. Vite provides a reproducible static build, while strict TypeScript checks the engine, schema, and editor interfaces.

### Performance and limits

The engine uses a single `requestAnimationFrame` loop with bounded time steps and pauses work in hidden tabs. Paused and reduced-motion scenes redraw on demand. The renderer stores particles in typed arrays, reuses glow sprites and backdrop textures, and rebuilds only the layer caches affected by a layer edit. Layout changes resize the backing store while preserving scene data. Auto quality reduces resolution and visible particle density when frame intervals are consistently long, and resets its estimate when a new scene opens.

Limits include 12 layers, 600 configured particles per layer, 3,200 rendered particles per scene, a 2× display DPR ceiling, and a 4.2-megapixel display canvas budget. The local library holds 24 named scenes. JSON imports are capped at 64 KB and numeric settings are clamped.

See [verification and performance](docs/VERIFICATION.md) for the measured baseline, test commands, and session measurements.

## Branding and screenshots

- [Original SVG logo and favicon](public/brand/asterism.svg)
- [Social preview](public/brand/social-preview.jpg)
- [Desktop studio](docs/screenshots/studio-desktop.jpg) and [mobile studio](docs/screenshots/studio-mobile.jpg)
- [Deep Space](docs/screenshots/deep-space.jpg), [Milky Way](docs/screenshots/milky-way.jpg), [Purple Nebula](docs/screenshots/purple-nebula.jpg), [Interstellar Journey](docs/screenshots/interstellar.jpg), [Solar System](docs/screenshots/solar-system.jpg), [Black Hole](docs/screenshots/black-hole.jpg), [Cosmic Dust](docs/screenshots/cosmic-dust.jpg), and [Hyperspace](docs/screenshots/hyperspace.jpg)

The original five raster icons had no documented license or attribution in the repository history. The new build uses original interface graphics, an SVG brand mark, and locally generated scene imagery. The original files are recorded in Git history. The scene thumbnails, screenshots, and share image can be regenerated against the development server with `node scripts/capture.mjs`.

## Static hosting and AllMighties

Run `npm ci` and `npm run build`, then serve `dist/` over HTTPS. The Vite build uses relative paths and can be hosted at the domain root or under a directory. Netlify uses `netlify.toml` to run the Vite build and publish `dist/`. Vercel uses `vercel.json` to select the Vite preset and publish the same directory. Set an absolute production URL for `og:image` when the canonical host is approved so external crawlers can resolve the social preview. [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build)

For an AllMighties product listing, use **Asterism Studio** as the title, the opening description above, and the SVG mark or social preview. A standalone product URL keeps the studio, browser storage, and downloads together. If AllMighties chooses to embed the studio later, grant the frame fullscreen permission and verify browser storage and download behavior for the selected hosting origins. The versioned scene JSON is the portable format for sharing presets across origins.

The scenes are artistic interpretations of astronomical imagery. They use composited visual effects for rings and apparent light bending. Video capture and seamless-loop export are outside this release. Local drafts are tied to the browser and origin, so JSON is the portable backup.
