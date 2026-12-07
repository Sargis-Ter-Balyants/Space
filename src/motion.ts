import { clamp, type Mode, type Settings } from "./config";
import { wrap } from "./generation";

export const MAX_STEP = 0.05;
export const MAX_CANVAS_PIXELS = 4_200_000;
export const MAX_EXPORT_SIDE = 3840;

export interface Frame {
  time: number;
  flight: number;
  x: number;
  y: number;
  zoom: number;
}

export class Camera {
  frame: Frame = { time: 0, flight: 0, x: 0, y: 0, zoom: 1 };
  pointer = { x: 0, y: 0 };
  private target = { x: 0, y: 0, zoom: 1 };
  private ambient = { x: 0, y: 0 };
  private manualChange = false;

  reset() {
    this.pointer = { x: 0, y: 0 };
    this.target = { x: 0, y: 0, zoom: 1 };
    this.ambient = { x: 0, y: 0 };
    this.manualChange = false;
    this.frame = { time: 0, flight: 0, x: 0, y: 0, zoom: 1 };
  }

  pan(x: number, y: number) {
    this.manualChange = true;
    this.target.x = clamp(this.target.x + x, -2, 2);
    this.target.y = clamp(this.target.y + y, -2, 2);
  }

  zoom(delta: number) {
    this.manualChange = true;
    this.target.zoom = clamp(this.target.zoom * Math.exp(delta), 0.8, 2.65);
  }

  advance(
    elapsed: number,
    settings: Settings,
    reduced: boolean,
    paused = false,
  ) {
    if (paused && !this.manualChange) return;
    const frame = this.frame;
    const step = boundedStep(elapsed);
    if (!paused) {
      const motion = reduced ? 0 : settings.lowIntensity ? 0.35 : 1;
      frame.time += step * motion;
      if (settings.mode === "flight")
        frame.flight += step * settings.speed * motion * 0.3;

      const drift = settings.mode === "drift" || settings.mode === "flight";
      const pointer = settings.mode === "pointer";
      this.ambient.x =
        motion *
        ((pointer ? this.pointer.x * 0.64 : 0) +
          (drift ? Math.sin(frame.time * settings.speed * 0.56) * 0.44 : 0));
      this.ambient.y =
        motion *
        ((pointer ? this.pointer.y * 0.64 : 0) +
          (drift ? Math.sin(frame.time * settings.speed * 0.39) * 0.28 : 0));
    }
    const blend = paused || reduced ? 1 : 1 - Math.exp(-8 * step);
    frame.x += (this.target.x + this.ambient.x - frame.x) * blend;
    frame.y += (this.target.y + this.ambient.y - frame.y) * blend;
    frame.zoom += (this.target.zoom - frame.zoom) * blend;
    this.manualChange = false;
  }
}

export function boundedStep(elapsed: number) {
  return Number.isFinite(elapsed) ? clamp(elapsed, 0, MAX_STEP) : 0;
}

export function rasterSize(
  width: number,
  height: number,
  dpr: number,
  quality: number,
) {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const ratio = Math.min(
    clamp(dpr, 0.5, 2) * quality,
    Math.sqrt(MAX_CANVAS_PIXELS / (w * h)),
    8192 / Math.max(w, h),
  );
  return {
    width: Math.max(1, Math.floor(w * ratio)),
    height: Math.max(1, Math.floor(h * ratio)),
  };
}

export function exportSize(width: number, height: number) {
  const ratio = MAX_EXPORT_SIDE / Math.max(1, width, height);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export function projectedStar(
  x: number,
  y: number,
  z: number,
  frame: Frame,
  mode: Mode,
) {
  if (mode !== "flight") return { x, y, stretch: 0, scale: 1 };
  const depth = 0.12 + wrap(z - frame.flight, 0.88);
  const scale = 0.31 / depth;
  return {
    x: (x - 0.5) * scale + 0.5,
    y: (y - 0.5) * scale + 0.5,
    stretch: clamp((scale - 0.32) * 0.054, 0, 0.12),
    scale,
  };
}

export function meteorAge(time: number, cadence: number, offset: number) {
  if (cadence <= 0) return null;
  const period = 7.9 / cadence;
  const clock = time + period * offset;
  const age = wrap(clock, period);
  return age > 0.91
    ? null
    : { progress: age / 0.91, cycle: Math.floor(clock / period) };
}
