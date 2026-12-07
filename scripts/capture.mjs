import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://127.0.0.1:4173";
const thumbDir = new URL("../public/scenes/", import.meta.url);
const shotsDir = new URL("../docs/screenshots/", import.meta.url);
await mkdir(thumbDir, { recursive: true });
await mkdir(shotsDir, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHROME_PATH ? undefined : "chrome",
  executablePath: process.env.PLAYWRIGHT_CHROME_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  await page.goto(url);
  await page.waitForSelector("#space[data-ready]");
  const thumbs = await page.evaluate(async () => {
    const [{ makePreset }, { presets }, { SceneRenderer }] = await Promise.all([
      import("/src/presets.ts"),
      import("/src/config.ts"),
      import("/src/renderer.ts"),
    ]);
    return presets.map((preset) => {
      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 234;
      const ctx = canvas.getContext("2d");
      new SceneRenderer().draw(
        ctx,
        canvas.width,
        canvas.height,
        makePreset(preset),
        { time: 0, flight: 0, x: 0, y: 0, zoom: 1 },
        1,
        true,
      );
      return [preset, canvas.toDataURL("image/webp", 0.82).split(",")[1]];
    });
  });
  await Promise.all(
    thumbs.map(([preset, content]) =>
      writeFile(
        new URL(`${preset}.webp`, thumbDir),
        Buffer.from(content, "base64"),
      ),
    ),
  );

  await page.reload();
  await page.waitForSelector("#space[data-ready]");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.screenshot({
    path: new URL("studio-desktop.jpg", shotsDir).pathname,
    quality: 91,
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [name] of thumbs) {
    await page.locator(`[data-preset="${name}"]`).click();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    await page.locator("#space").screenshot({
      path: new URL(`${name}.jpg`, shotsDir).pathname,
      quality: 91,
    });
  }

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "no-preference",
  });
  await mobile.goto(url);
  await mobile.waitForSelector("#space[data-ready]");
  await mobile.screenshot({
    path: new URL("studio-mobile.jpg", shotsDir).pathname,
    fullPage: true,
    quality: 90,
  });

  const social = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: "reduce",
  });
  await social.goto(url);
  await social.waitForSelector("#space[data-ready]");
  await social.addStyleTag({
    content: `
    .topbar { position: fixed; z-index: 3; border: 0; padding: 0 50px; background: transparent; height: 95px; }
    .identity strong { font-size: 30px; }
    .identity img { width: 54px; height: 54px; }
    .identity span { font-size: 9px; }
    .top-actions, .stage-top, .stage-bottom, .inspector, .collection { display: none; }
    .stage { position: fixed; inset: 0; width: 100vw; height: 100vh; border: 0; border-radius: 0; }
    .stage-copy { bottom: 57px; left: 50px; max-width: 85vw; }
    .stage-copy h1 { font-size: 77px; }
    .stage-copy p { font-size: 25px; }
  `,
  });
  await social.locator("#scene-title").evaluate((node) => {
    node.textContent = "Make space your own.";
  });
  await social.locator("#scene-description").evaluate((node) => {
    node.textContent = "A procedural universe creator.";
  });
  await social.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await social.screenshot({
    path: new URL("../public/brand/social-preview.jpg", import.meta.url)
      .pathname,
    quality: 93,
  });
} finally {
  await browser.close();
}
