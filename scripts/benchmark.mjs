import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const target = process.argv[2] ?? "http://127.0.0.1:4173";
const sustainedSeconds = Number(process.env.ASTERISM_SOAK_SECONDS ?? 0);
const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
  args: ["--enable-precise-memory-info"],
});

const round = (number) => Number(number.toFixed(2));
const mib = (bytes) => round(bytes / 1048576);

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.paintCount = 0;
    window.longTaskMs = 0;
    window.firstCanvasDraw = 0;
    for (const method of ["clearRect", "fillRect"]) {
      const original = CanvasRenderingContext2D.prototype[method];
      CanvasRenderingContext2D.prototype[method] = function (...args) {
        if (this.canvas.id === "space" && args[0] === 0 && args[1] === 0) {
          window.paintCount++;
          if (!window.firstCanvasDraw)
            window.firstCanvasDraw = performance.now();
        }
        return original.apply(this, args);
      };
    }
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        window.longTaskMs += entry.duration;
    }).observe({ type: "longtask", buffered: true });
  });
  const session = await page.context().newCDPSession(page);
  await session.send("Performance.enable");
  await page.goto(target);
  await page.waitForFunction(() => window.paintCount > 0);
  const navigation = await page.evaluate(() => ({
    domContentLoaded:
      performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd,
    firstCanvasDraw: window.firstCanvasDraw,
    firstContentfulPaint: performance.getEntriesByName(
      "first-contentful-paint",
    )[0]?.startTime,
  }));

  if (await page.locator("#camera-mode").count())
    await page.locator("#camera-mode").selectOption("pointer");
  const taskTime = async () =>
    (await session.send("Performance.getMetrics")).metrics.find(
      (item) => item.name === "TaskDuration",
    ).value;
  await page.mouse.move(700, 425);
  const taskStart = await taskTime();
  const frames = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const gaps = [];
        const start = performance.now();
        let last = start;
        let ticks = 0;
        const paints = window.paintCount;
        const taskMs = window.longTaskMs;
        const stage = document.querySelector("#space");
        function tick(now) {
          if (ticks % 30 === 0) {
            const coords = {
              clientX: 340 + 140 * Math.sin(ticks / 80),
              clientY: 280 + 90 * Math.cos(ticks / 120),
              bubbles: true,
              pointerType: "mouse",
            };
            stage.dispatchEvent(new MouseEvent("mousemove", coords));
            stage.dispatchEvent(new PointerEvent("pointermove", coords));
          }
          if (ticks) gaps.push(now - last);
          last = now;
          ticks++;
          if (now - start < 10000) requestAnimationFrame(tick);
          else
            resolve({
              gaps,
              paints: window.paintCount - paints,
              elapsed: now - start,
              longTaskMs: window.longTaskMs - taskMs,
              canvas: [stage.width, stage.height],
            });
        }
        requestAnimationFrame(tick);
      }),
  );
  const taskMs = ((await taskTime()) - taskStart) * 1000;
  await session.send("HeapProfiler.collectGarbage");
  const heap = await session.send("Runtime.getHeapUsage");
  const sorted = frames.gaps.sort((a, b) => a - b);
  const percentile = (p) => round(sorted[Math.floor((sorted.length - 1) * p)]);
  const report = {
    target,
    chrome: browser.version(),
    navigationMs: Object.fromEntries(
      Object.entries(navigation).map(([key, val]) => [
        key,
        val == null ? null : round(val),
      ]),
    ),
    paintCallsPerSecond: round(frames.paints / (frames.elapsed / 1000)),
    frameGapMs: {
      p50: percentile(0.5),
      p95: percentile(0.95),
      p99: percentile(0.99),
    },
    framesOver25Ms: sorted.filter((value) => value > 25).length,
    longTaskMs: round(frames.longTaskMs),
    mainThreadTaskMs: round(taskMs),
    canvas: frames.canvas,
    retainedJsHeapMiB: mib(heap.usedSize),
    errors,
  };

  if (sustainedSeconds > 0) {
    report.soak = [{ elapsed: 0, retainedJsHeapMiB: mib(heap.usedSize) }];
    const started = Date.now();
    for (let sec = 0; sec < sustainedSeconds; sec += 15) {
      await page.waitForTimeout(Math.min(15, sustainedSeconds - sec) * 1000);
      if (await page.locator("#presets").count()) {
        const idx = (sec / 15) % 8;
        await page.locator("#presets button").nth(idx).click();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
      }
      await session.send("HeapProfiler.collectGarbage");
      const sample = await session.send("Runtime.getHeapUsage");
      report.soak.push({
        elapsed: round((Date.now() - started) / 1000),
        retainedJsHeapMiB: mib(sample.usedSize),
      });
    }
  }

  console.log(JSON.stringify(report, null, 2));
  if (process.env.ASTERISM_BENCHMARK_OUTPUT) {
    await writeFile(
      process.env.ASTERISM_BENCHMARK_OUTPUT,
      JSON.stringify(report, null, 2) + "\n",
    );
  }
} finally {
  await browser.close();
}
