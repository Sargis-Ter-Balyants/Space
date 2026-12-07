import { surface } from "./backdrop";
import { type Scene } from "./config";
import { Camera, exportSize, rasterSize } from "./motion";
import { SceneRenderer } from "./renderer";

export class Engine {
  readonly camera = new Camera();
  private readonly renderer = new SceneRenderer();
  private readonly abort = new AbortController();
  private readonly preference = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly observer: ResizeObserver;
  private readonly ctx: CanvasRenderingContext2D;
  private scheduled = 0;
  private lastTime = 0;
  private dirty = true;
  private paused = false;
  private autoQuality = 2;
  private performanceWindow = { frames: 0, misses: 0 };
  private viewport = { width: 1, height: 1 };
  private pixelRatio = 0;
  private rasterQuality = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private scene: Scene,
  ) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D is unavailable");
    this.ctx = ctx;
    this.observer = new ResizeObserver(() => {
      this.resize();
      this.invalidate();
    });
    this.observer.observe(canvas);
    const options = { signal: this.abort.signal };
    this.preference.addEventListener(
      "change",
      () => {
        this.lastTime = 0;
        this.invalidate();
      },
      options,
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) this.suspend();
        else this.invalidate();
      },
      options,
    );
    window.addEventListener(
      "resize",
      () => {
        this.resize();
        this.invalidate();
      },
      options,
    );
    window.addEventListener(
      "pagehide",
      (event) => {
        if (event.persisted) this.suspend();
        else this.destroy();
      },
      options,
    );
    window.addEventListener("pageshow", () => this.invalidate(), options);
    this.resize();
    this.invalidate();
  }

  get reduced() {
    return this.preference.matches || this.scene.settings.reduced;
  }

  private get quality() {
    switch (this.scene.settings.quality) {
      case "low":
        return 0;
      case "medium":
        return 1;
      case "high":
        return 2;
      default:
        return this.autoQuality;
    }
  }

  update(scene: Scene, resetCamera = false) {
    this.scene = scene;
    this.lastTime = 0;
    if (resetCamera) {
      this.camera.reset();
      this.autoQuality = 2;
      this.performanceWindow = { frames: 0, misses: 0 };
    }
    this.invalidate();
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused && !this.dirty) this.suspend();
    else {
      this.lastTime = 0;
      this.invalidate();
    }
  }

  suspend() {
    cancelAnimationFrame(this.scheduled);
    this.scheduled = 0;
    this.lastTime = 0;
  }

  destroy() {
    this.suspend();
    this.observer.disconnect();
    this.abort.abort();
    this.renderer.clear();
    this.canvas.width = 1;
    this.canvas.height = 1;
  }

  invalidate() {
    this.dirty = true;
    if (!document.hidden && !this.scheduled && !this.abort.signal.aborted) {
      this.scheduled = requestAnimationFrame(this.tick);
    }
  }

  private resize() {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.viewport = { width: Math.max(1, width), height: Math.max(1, height) };
    this.pixelRatio = window.devicePixelRatio;
    this.rasterQuality = this.quality;
    const raster = rasterSize(
      width,
      height,
      this.pixelRatio,
      [0.66, 0.84, 1][this.rasterQuality],
    );
    if (
      raster.width !== this.canvas.width ||
      raster.height !== this.canvas.height
    ) {
      this.canvas.width = raster.width;
      this.canvas.height = raster.height;
    }
  }

  private trackQuality(step: number) {
    if (
      this.scene.settings.quality !== "auto" ||
      this.autoQuality === 0 ||
      step <= 0
    )
      return;
    const stats = this.performanceWindow;
    stats.frames++;
    if (step >= 0.024) stats.misses++;
    if (stats.frames >= 120) {
      if (stats.misses / stats.frames > 0.24) this.autoQuality--;
      this.performanceWindow = { frames: 0, misses: 0 };
    }
  }

  private tick = (time: number) => {
    this.scheduled = 0;
    if (document.hidden) return;
    const still = this.paused || this.reduced;
    const step = this.lastTime ? (time - this.lastTime) / 1000 : 0;
    this.lastTime = still ? 0 : time;
    if (!still) this.trackQuality(step);
    if (
      this.rasterQuality !== this.quality ||
      this.pixelRatio !== window.devicePixelRatio
    )
      this.resize();
    if (this.dirty || !still) {
      this.dirty = false;
      this.camera.advance(step, this.scene.settings, this.reduced, this.paused);
      const { width, height } = this.viewport;
      this.ctx.setTransform(
        this.canvas.width / width,
        0,
        0,
        this.canvas.height / height,
        0,
        0,
      );
      this.renderer.draw(
        this.ctx,
        width,
        height,
        this.scene,
        this.camera.frame,
        this.quality,
        this.reduced,
      );
      this.canvas.dataset.ready = "true";
    }
    if (!still) this.scheduled = requestAnimationFrame(this.tick);
  };

  async png() {
    const { width, height } = this.viewport;
    const pixels = exportSize(width, height);
    const { canvas, ctx } = surface(pixels.width, pixels.height);
    const renderer = new SceneRenderer();
    try {
      ctx.setTransform(
        canvas.width / width,
        0,
        0,
        canvas.height / height,
        0,
        0,
      );
      renderer.draw(
        ctx,
        width,
        height,
        this.scene,
        this.camera.frame,
        3,
        this.reduced,
      );
      return await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("The browser could not encode the PNG."));
        }, "image/png");
      });
    } finally {
      renderer.clear();
      canvas.width = 1;
      canvas.height = 1;
    }
  }
}
