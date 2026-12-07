import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { presets } from "../src/config.ts";
import { compositions } from "../src/presets.ts";

async function open(page: Page) {
  await page.goto("/");
  await expect(page.locator("#space")).toHaveAttribute("data-ready", "true");
}

function fingerprint(canvas: Locator) {
  return canvas.evaluate((node: HTMLCanvasElement) => {
    const sample = document.createElement("canvas");
    sample.width = 96;
    sample.height = 64;
    const ctx = sample.getContext("2d")!;
    ctx.drawImage(node, 0, 0, sample.width, sample.height);
    let hash = 2166136261;
    for (const pixel of ctx.getImageData(0, 0, sample.width, sample.height)
      .data) {
      hash = Math.imul(hash ^ pixel, 16777619);
    }
    return hash;
  });
}

test("each preset renders, has a valid thumbnail, and leaves the browser error-free", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  const rendered = new Set<string>();
  for (const preset of presets) {
    const card = page.locator(`[data-preset="${preset}"]`);
    await expect
      .poll(() =>
        card
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await card.click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      compositions[preset].title,
    );
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    rendered.add(
      await page
        .locator("#space")
        .evaluate((canvas: HTMLCanvasElement) =>
          canvas.toDataURL("image/webp", 0.7),
        ),
    );
  }
  expect(rendered.size).toBe(8);
  expect(errors).toEqual([]);
});

test("edits, orders, duplicates, hides, resets and removes layers with live canvas", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("tab", { name: /Layers/ }).click();
  const rows = page.locator(".layer-row");
  const initial = await rows.count();
  await expect(
    page.getByRole("button", { name: "Move Shooting stars forward" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Add back" }).click();
  await expect(rows).toHaveCount(initial + 1);
  await expect(rows.last()).toContainText("Star field");
  await expect(
    rows.last().getByRole("button", { name: /backward/ }),
  ).toBeDisabled();
  await page.getByLabel("Layer name").fill("Blue foreground");
  await page.getByLabel("Layer name").press("Tab");
  await expect(rows.last()).toContainText("Blue foreground");
  await page
    .getByRole("button", { name: "Move Blue foreground forward" })
    .click();
  await expect(rows.nth(initial - 1)).toContainText("Blue foreground");
  await page.getByRole("button", { name: "Hide Blue foreground" }).click();
  await expect(
    page.getByRole("button", { name: "Show Blue foreground" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(rows).toHaveCount(initial + 2);
  await page.getByLabel("Layer type").selectOption("planet");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(page.getByLabel("Layer name")).toHaveValue("Planet");
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(rows).toHaveCount(initial + 1);
  await page.reload();
  await page.getByRole("tab", { name: /Layers/ }).click();
  await expect(rows).toHaveCount(initial + 1);
});

test("persists named scenes and round-trips JSON and high-resolution PNG", async ({
  page,
}) => {
  await open(page);
  const seed = page.getByLabel("Scene seed", { exact: true });
  await seed.fill("BROWSER-SEED");
  await seed.press("Enter");
  await page.getByRole("button", { name: "Save scene" }).click();
  await page.getByLabel("Scene name").fill("Browser scene");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Save scene", exact: true })
    .click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Browser scene",
  );
  await expect(seed).toHaveValue("BROWSER-SEED");

  await page.getByRole("button", { name: "Export", exact: true }).click();
  let downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON" }).click();
  const json = await downloading;
  const content = await readFile(await json.path());
  expect(JSON.parse(content.toString()).seed).toBe("BROWSER-SEED");

  await page.getByRole("button", { name: "Export", exact: true }).click();
  downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG" }).click();
  const png = await readFile(await (await downloading).path());
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(Math.max(png.readUInt32BE(16), png.readUInt32BE(20))).toBe(3840);

  await page.getByRole("button", { name: "My scenes" }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Browser scene", exact: true }),
  ).toBeVisible();
  await page.locator("#import-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{!"),
  });
  await expect(page.locator("#dialog-status")).toContainText("invalid JSON");
  const input = JSON.parse(content.toString());
  input.name = 'Imported <img src="bad">';
  await page.locator("#import-file").setInputFiles({
    name: "good.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(input)),
  });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(input.name);
  await expect(page.locator("#scene-title img")).toHaveCount(0);
});

test("pause suspends canvas work, keyboard zoom works, and reduced motion is respected", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Pause animation" }).click();
  const canvas = page.locator("#space");
  const initial = await fingerprint(canvas);
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await fingerprint(canvas)).toBe(initial);
  await canvas.focus();
  await page.keyboard.press("Equal");
  await expect.poll(() => fingerprint(canvas)).not.toBe(initial);
  const originalWidth = await canvas.evaluate(
    (node: HTMLCanvasElement) => node.width,
  );
  await page.getByText("Advanced settings").click();
  await page.getByLabel("Graphics quality").selectOption("low");
  await expect
    .poll(() => canvas.evaluate((node: HTMLCanvasElement) => node.width))
    .toBeLessThan(originalWidth);
  await page.getByRole("button", { name: "Distraction-free view" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Resume animation" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(
    page.getByRole("button", { name: "Animation paused by reduced motion" }),
  ).toBeDisabled();
});

test("responsive layouts, touch panning, orientation changes and accessible controls", async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Touch dispatch uses Chromium CDP.");
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Controls", exact: true }).tap();
  await expect(
    page.getByRole("heading", { name: "Scene controls" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Collapse scene controls" }).tap();
  const canvas = page.locator("#space");
  const bounds = (await canvas.boundingBox())!;
  const session = await context.newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
  ) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const before = await fingerprint(canvas);
  await touch("touchStart", bounds.x + 130, bounds.y + 140);
  await touch("touchMove", bounds.x + 210, bounds.y + 173);
  await touch("touchEnd", 0, 0);
  await expect.poll(() => fingerprint(canvas)).not.toBe(before);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Purple Nebula",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    844,
  );
  await context.close();
});

test("axe detects no rule violations in the studio and editor tabs", async ({
  page,
}) => {
  await open(page);
  const scan = () =>
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
  expect((await scan()).violations).toEqual([]);
  await page.getByRole("tab", { name: /Layers/ }).click();
  expect((await scan()).violations).toEqual([]);
});

test("suspends drawing in a background document and resumes on visibility", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const prototype = CanvasRenderingContext2D.prototype;
    const original = prototype.fillRect;
    prototype.fillRect = function (x, y, width, height) {
      if (this.canvas.id === "space" && x === 0 && y === 0)
        this.canvas.dataset.draws = String(
          Number(this.canvas.dataset.draws ?? 0) + 1,
        );
      original.call(this, x, y, width, height);
    };
  });
  await open(page);
  const canvas = page.locator("#space");
  const firstDraw = Number(await canvas.getAttribute("data-draws"));
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-draws")))
    .toBeGreaterThan(firstDraw);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const stopped = await canvas.getAttribute("data-draws");
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await canvas.getAttribute("data-draws")).toBe(stopped);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect
    .poll(async () => Number(await canvas.getAttribute("data-draws")))
    .toBeGreaterThan(Number(stopped));
});
