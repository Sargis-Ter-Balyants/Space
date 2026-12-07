import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_LAYERS,
  MAX_PARTICLES,
  MAX_SCENE_BYTES,
  moveLayer,
  newLayer,
  validateScene,
} from "../src/config.ts";
import {
  generateParticles,
  particleCounts,
  STAR_STRIDE,
  wrap,
} from "../src/generation.ts";
import {
  boundedStep,
  Camera,
  exportSize,
  MAX_CANVAS_PIXELS,
  meteorAge,
  projectedStar,
  rasterSize,
} from "../src/motion.ts";
import { defaultScene, makePreset } from "../src/presets.ts";
import {
  importScene,
  loadLibrary,
  saveNamed,
  serializeScene,
  storeLibrary,
} from "../src/storage.ts";

test("seeded generation is reproducible and independent of layer position", () => {
  const [layer] = defaultScene.layers.filter((item) => item.type === "stars");
  const first = generateParticles("test", layer);
  assert.deepEqual(
    first,
    generateParticles("test", { ...layer, opacity: 0.1, speed: 1.2 }),
  );
  assert.notDeepEqual(first, generateParticles("test-2", layer));
  assert.notDeepEqual(
    first,
    generateParticles("test", { ...layer, id: "other-layer" }),
  );
});

test("layer reordering preserves identity and leaves both ends bounded", () => {
  const layers = defaultScene.layers;
  const [first, second] = layers;
  assert.strictEqual(moveLayer(layers, first.id, -1), layers);
  assert.strictEqual(moveLayer(layers, layers.at(-1)!.id, 1), layers);
  assert.strictEqual(moveLayer(layers, "missing", 1), layers);
  const reordered = moveLayer(layers, first.id, 1);
  assert.strictEqual(reordered[0], second);
  assert.strictEqual(reordered[1], first);
});

test("fractional particle radii stay in the requested interval", () => {
  const scene = generateParticles("fractional", {
    ...newLayer("test"),
    minRadius: 0.23,
    maxRadius: 0.48,
  });
  const radii = scene.filter((_, index) => index % STAR_STRIDE === 2);
  assert.ok(radii.every((radius) => radius >= 0.23 && radius <= 0.48));
  assert.ok(new Set(radii).size > 30);
});

test("validation repairs IDs, clamps numeric fields, and rejects unknown values", () => {
  const scene = validateScene(
    {
      settings: {
        density: 999,
        brightness: -2,
        quality: "bad",
        background: "#qwerty",
        depth: Infinity,
      },
      layers: [
        {
          id: "stars",
          count: 8000,
          minRadius: 12,
          maxRadius: 0.25,
          type: "bad",
        },
        { id: "stars", opacity: -5, visible: "false" },
        { id: "bad id", count: "19" },
      ],
    },
    defaultScene,
  );
  assert.equal(scene.settings.density, 1.6);
  assert.equal(scene.settings.brightness, 0.15);
  assert.equal(scene.settings.depth, defaultScene.settings.depth);
  assert.equal(scene.settings.quality, "auto");
  assert.equal(scene.settings.background, defaultScene.settings.background);
  assert.equal(scene.layers[0].type, "stars");
  assert.equal(scene.layers[0].count, 600);
  assert.equal(scene.layers[0].minRadius, 0.25);
  assert.equal(scene.layers[0].maxRadius, 12);
  assert.equal(scene.layers[1].opacity, 0);
  assert.equal(scene.layers[1].visible, true);
  assert.equal(scene.layers[2].count, 240);
  assert.equal(new Set(scene.layers.map((layer) => layer.id)).size, 3);
});

test("layer and particle budgets apply even to hostile import values", () => {
  const scene = validateScene(
    {
      settings: { density: 1e6 },
      layers: Array.from({ length: 100 }, (_, index) => ({
        id: `star-${index}`,
        count: 1e12,
      })),
    },
    defaultScene,
  );
  assert.equal(scene.layers.length, MAX_LAYERS);
  const counts = particleCounts(scene, 1);
  assert.ok(counts.reduce((sum, count) => sum + count, 0) <= MAX_PARTICLES);
  assert.ok(counts.every((count) => count > 0));
});

test("camera damping and flight distance agree at 30 and 120 Hz", () => {
  const settings = { ...defaultScene.settings, mode: "flight" as const };
  const run = (fps: number) => {
    const camera = new Camera();
    camera.pan(0.4, 0.2);
    camera.zoom(0.2);
    for (let i = 0; i < fps; i++) camera.advance(1 / fps, settings, false);
    return camera.frame;
  };
  const slow = run(30);
  const fast = run(120);
  assert.ok(Math.abs(fast.time - slow.time) < 1e-8);
  assert.ok(Math.abs(fast.flight - slow.flight) < 1e-8);
  assert.ok(Math.abs(fast.zoom - slow.zoom) < 1e-8);
  assert.ok(Math.abs(fast.x - slow.x) < 0.004);
  assert.equal(boundedStep(3), 0.05);
  assert.equal(boundedStep(-3), 0);
  assert.equal(boundedStep(Number.NaN), 0);
});

test("wrap and meteor lifecycles handle both boundaries and disabled cadence", () => {
  assert.equal(wrap(-1, 10), 9);
  assert.equal(wrap(30, 10), 0);
  assert.equal(meteorAge(1, 0, 0), null);
  assert.equal(meteorAge(1, 1, 0), null);
  assert.deepEqual(meteorAge(0, 1, 0), { progress: 0, cycle: 0 });
  assert.ok(meteorAge(0.9, 1, 0)!.progress < 1);
  assert.equal(meteorAge(7.9, 1, 0)?.cycle, 1);
  const frame = new Camera().frame;
  const point = projectedStar(0.7, 0.4, frame.flight, frame, "flight");
  assert.ok(
    Number.isFinite(point.x) &&
      Number.isFinite(point.y) &&
      point.stretch <= 0.12,
  );
});

test("viewport rasterization handles high DPI, large monitors and zero-sized stages", () => {
  assert.deepEqual(rasterSize(0, 0, 1, 1), { width: 1, height: 1 });
  assert.deepEqual(rasterSize(390, 620, 3, 1), { width: 780, height: 1240 });
  const large = rasterSize(3840, 2160, 2, 1);
  assert.ok(large.width * large.height <= MAX_CANVAS_PIXELS);
  assert.ok(Math.abs(large.width / large.height - 3840 / 2160) < 0.01);
  assert.deepEqual(exportSize(1920, 1080), { width: 3840, height: 2160 });
  assert.deepEqual(exportSize(1080, 1920), { width: 2160, height: 3840 });
  assert.ok(rasterSize(80_000, 125, 2, 1).width <= 8192);
});

test("versioned JSON round-trips a scene and rejects invalid or oversized files", () => {
  const scene = makePreset("black-hole");
  assert.deepEqual(importScene(serializeScene(scene)), scene);
  assert.throws(() => importScene("{ invalid JSON"), /invalid JSON/);
  assert.throws(
    () => importScene(JSON.stringify({ ...scene, version: 31 })),
    /unsupported/,
  );
  assert.throws(
    () => importScene(JSON.stringify({ ...scene, settings: undefined })),
    /missing/,
  );
  assert.throws(() => importScene("x".repeat(MAX_SCENE_BYTES + 1)), /64 KB/);
});

test("the library restores the draft, overwrites saved names and recovers damaged storage", () => {
  const data = new Map<string, string>();
  const memory = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
  let library = loadLibrary(memory);
  assert.deepEqual(library.current, defaultScene);
  library = saveNamed(library, makePreset("cosmic-dust"), "First");
  library = saveNamed(library, makePreset("hyperspace"), "first");
  library.current = makePreset("milky-way");
  storeLibrary(memory, library);
  assert.deepEqual(loadLibrary(memory), library);
  assert.equal(library.saved.length, 1);
  assert.equal(library.saved[0].preset, "hyperspace");
  for (const key of data.keys()) data.set(key, "broken JSON");
  assert.deepEqual(loadLibrary(memory).current, defaultScene);
});

test("the renderer keeps existing particle buffers on reorder and independent edits", async () => {
  const { SceneRenderer } = await import("../src/renderer.ts");
  const renderer = new SceneRenderer();
  const layers = defaultScene.layers.filter((layer) => layer.type === "stars");
  const scene = { ...defaultScene, layers };
  // Particle creation is pure. A minimal canvas double supplies the sprite drawing methods.
  const ctx = Object.create(null);
  for (const key of [
    "fillRect",
    "save",
    "translate",
    "rotate",
    "beginPath",
    "moveTo",
    "lineTo",
    "fill",
    "restore",
  ]) {
    ctx[key] = () => undefined;
  }
  ctx.createRadialGradient = ctx.createLinearGradient = () => ({
    addColorStop() {},
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { createElement: () => ({ getContext: () => ctx }) },
  });
  try {
    renderer.prepare(scene, 2);
    const far = renderer.getParticles("far");
    const near = renderer.getParticles("near");
    assert.ok(far?.length && near?.length);
    renderer.prepare({ ...scene, layers: [...layers].reverse() }, 2);
    assert.strictEqual(renderer.getParticles("far"), far);
    assert.strictEqual(renderer.getParticles("near"), near);
    const edited = { ...layers[0], opacity: 0.21, color: "#ffffff" };
    renderer.prepare({ ...scene, layers: [edited, ...layers.slice(1)] }, 2);
    assert.strictEqual(renderer.getParticles("far"), far);
    renderer.prepare(
      { ...scene, layers: [{ ...edited, count: 150 }, ...layers.slice(1)] },
      2,
    );
    assert.notStrictEqual(renderer.getParticles("far"), far);
    assert.strictEqual(renderer.getParticles("near"), near);
    renderer.clear();
    assert.equal(renderer.getParticles("far"), undefined);
  } finally {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("pausing preserves the camera pose while allowing manual reframing", () => {
  const camera = new Camera();
  const settings = { ...defaultScene.settings, mode: "pointer" as const };
  camera.pointer.x = 0.77;
  for (let i = 0; i < 24; i++) camera.advance(1 / 60, settings, false);
  const frozen = { ...camera.frame };
  camera.pointer.x = -0.5;
  camera.advance(1, settings, false, true);
  assert.deepEqual(camera.frame, frozen);
  camera.zoom(0.13);
  camera.advance(0, settings, false, true);
  assert.ok(camera.frame.zoom > frozen.zoom);
  assert.equal(camera.frame.time, frozen.time);
});
