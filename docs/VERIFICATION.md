# Verification

## Baseline audit

The baseline is Space at commit `84dc345`. Its seven default layers produce 46 circular stars. Pointer events replace a zero-delay interval that rebuilds the star array with `map` and paints shadows for each star. Motion advances per timer tick and pointer coordinates leak into global scope. The radius formula floors fractional values and can exceed the configured interval. Layer edits and reorder operations regenerate every star. Moving past the final layer can insert an undefined entry. The canvas sizes itself once at load, and settings depend on fragile relative image paths and controls without keyboard semantics.

The modernization uses paint-synchronized updates, elapsed-time movement, independently cached layers, continuous radii, explicit entity and layer bounds, responsive raster sizing, and native form controls. It removes five raster icons whose license or origin could not be established in the tracked files or history.

## Measured performance

Both runs used headless Chrome 158.0.8127.108, an Apple M2 Mac with 8 GB of RAM, localhost, a 1440 × 900 browser viewport, 1× device scale, and a ten-second pointer trace. The original page ran from commit `84dc345`. The studio ran from a production build with Purple Nebula and Pointer parallax selected for the interaction trace. Navigation samples used a new browser context. Actual canvas dimensions differ because the studio reserves space for controls.

| Measurement                                          |              Original |       Asterism Studio |
| ---------------------------------------------------- | --------------------: | --------------------: |
| Canvas redraw submissions per second                 |                 258.2 |                 54.94 |
| Browser frame interval p50 / p95 / p99               | 16.7 / 16.8 / 16.8 ms | 16.7 / 16.7 / 16.8 ms |
| Browser frame intervals longer than 25 ms            |                     0 |                     1 |
| Main-thread task time in the 10 s interaction sample |                277 ms |                675 ms |
| First contentful paint                               |                244 ms |                484 ms |
| First canvas draw submission                         |                212 ms |                631 ms |
| Retained JavaScript heap after forced GC             |              2.19 MiB |              2.63 MiB |
| Canvas backing dimensions                            |            1440 × 900 |            1053 × 607 |

Canvas submissions fell by approximately 79% and p95 frame cadence stayed close to the display interval. The studio generated substantially more scene content and used more CPU, retained heap, and initial loading time on this sample. Canvas calls measure draw submissions, and browser frame gaps measure the cadence of the probe. The JavaScript heap figure excludes canvas backing stores, native browser memory, and GPU allocations.

The soak ran for 183 seconds with 12 preset switches, cycling through all eight scenes. Post-GC retained JavaScript heap started at 2.63 MiB, ranged from 2.62 to 3.08 MiB, and ended at 2.81 MiB. No uncaught page errors were recorded. The samples showed no steady increase over this window. Longer sessions and native graphics memory are outside the measurement.

[Original measurements](benchmarks/original.json) · [Studio measurements](benchmarks/studio.json)

### Reproduce the benchmark

Use separate terminals for the two local servers. The benchmark script samples paint calls, browser frame gaps, and post-GC heap through Playwright and Chrome DevTools Protocol.

```sh
baseline=$(mktemp -d)
git archive 84dc345 | tar -x -C "$baseline"
python3 -m http.server 4172 --bind 127.0.0.1 --directory "$baseline"
```

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4175 --strictPort
```

```sh
npm run benchmark -- http://127.0.0.1:4172
ASTERISM_SOAK_SECONDS=180 npm run benchmark -- http://127.0.0.1:4175
```

## Checks

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
ASTERISM_BROWSER=firefox npm run test:browser
ASTERISM_BROWSER=webkit npm run test:browser
```

Browser checks use installed desktop Chrome by default. Set `PLAYWRIGHT_CHROME_PATH` for another Chromium executable. For the optional browser passes, install engines with `npx playwright install firefox webkit`. The touch test uses Chromium's DevTools Protocol. Desktop, 390-pixel portrait, and 844-pixel landscape viewports were exercised in automation.

Formatting, lint, type checking, the production build, and all 12 unit tests passed. Chrome passed all seven browser tests. WebKit passed six tests and skipped the Chromium-only touch check. On this machine Playwright's Firefox build exited before opening a page with “Could not find profile folder”, including on retry with a separate temporary directory. Firefox behavior and physical mobile devices remain unverified.

The production bundle also loaded with every requested asset over a plain static server at `/studio/`. The social preview returned HTTP 200 and the document stayed within a 320-pixel viewport.
