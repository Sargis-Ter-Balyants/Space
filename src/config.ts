export const VERSION = 1;
export const MAX_LAYERS = 12;
export const MAX_LAYER_PARTICLES = 600;
export const MAX_PARTICLES = 3200;
export const MAX_SCENES = 24;
export const MAX_SCENE_BYTES = 64 * 1024;

export const layerTypes = [
  "stars",
  "dust",
  "nebula",
  "planet",
  "meteors",
] as const;
export const presets = [
  "deep-space",
  "milky-way",
  "purple-nebula",
  "interstellar",
  "solar-system",
  "black-hole",
  "cosmic-dust",
  "hyperspace",
] as const;
export const modes = ["pointer", "drift", "drag", "flight"] as const;
export const qualities = ["auto", "low", "medium", "high"] as const;

export type LayerType = (typeof layerTypes)[number];
export type Preset = (typeof presets)[number];
export type Mode = (typeof modes)[number];
export type Quality = (typeof qualities)[number];

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  opacity: number;
  count: number;
  minRadius: number;
  maxRadius: number;
  speed: number;
  color: string;
  glowColor: string;
  naturalColors: boolean;
  glow: number;
  blur: number;
}

export interface Settings {
  density: number;
  depth: number;
  brightness: number;
  glow: number;
  twinkle: number;
  nebula: number;
  background: string;
  horizon: string;
  speed: number;
  parallax: number;
  meteors: number;
  quality: Quality;
  mode: Mode;
  reduced: boolean;
  lowIntensity: boolean;
}

export interface Scene {
  version: typeof VERSION;
  name: string;
  preset: Preset;
  seed: string;
  settings: Settings;
  layers: Layer[];
}

export const ranges = {
  density: [0, 1.6],
  depth: [0, 2],
  brightness: [0.15, 1.6],
  glow: [0, 1.6],
  twinkle: [0, 1],
  nebula: [0, 1.6],
  speed: [0, 2],
  parallax: [0, 2],
  meteors: [0, 2],
} as const;

export const layerRanges = {
  opacity: [0, 1],
  count: [0, MAX_LAYER_PARTICLES],
  radius: [0.1, 12],
  speed: [0, 2],
  glow: [0, 2],
  blur: [0, 1],
} as const;

export const defaultSettings: Settings = {
  density: 1,
  depth: 0.8,
  brightness: 0.92,
  glow: 0.85,
  twinkle: 0.35,
  nebula: 1,
  background: "#080716",
  horizon: "#180d2c",
  speed: 0.42,
  parallax: 0.55,
  meteors: 0.32,
  quality: "auto",
  mode: "drift",
  reduced: false,
  lowIntensity: false,
};

const typeNames: Record<LayerType, string> = {
  stars: "Star field",
  dust: "Cosmic dust",
  nebula: "Nebula",
  planet: "Planet",
  meteors: "Shooting stars",
};

export function colorFrom(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[a-f\d]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function numberFrom(
  value: unknown,
  fallback: number,
  bounds: readonly [number, number],
) {
  return typeof value === "number" && Number.isFinite(value)
    ? clamp(value, ...bounds)
    : fallback;
}

function optionFrom<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}

function booleanFrom(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

export function textFrom(value: unknown, fallback: string, max: number) {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, max)
    : fallback;
}

export function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function newLayer(id: string, type: LayerType = "stars"): Layer {
  return {
    id,
    name: typeNames[type],
    type,
    visible: true,
    opacity: 0.8,
    count: 240,
    minRadius: 0.24,
    maxRadius: 1.5,
    speed: 0.6,
    color: "#d2dfff",
    glowColor: "#a792ff",
    naturalColors: true,
    glow: 0.7,
    blur: 0.25,
  };
}

export function validateLayer(value: unknown, id: string): Layer {
  const input = record(value);
  const base = newLayer(id, optionFrom(input.type, layerTypes, "stars"));
  const min = numberFrom(input.minRadius, base.minRadius, layerRanges.radius);
  const max = numberFrom(input.maxRadius, base.maxRadius, layerRanges.radius);
  return {
    id,
    type: base.type,
    name: textFrom(input.name, base.name, 48),
    visible: booleanFrom(input.visible, base.visible),
    opacity: numberFrom(input.opacity, base.opacity, layerRanges.opacity),
    count: Math.round(numberFrom(input.count, base.count, layerRanges.count)),
    minRadius: Math.min(min, max),
    maxRadius: Math.max(min, max),
    speed: numberFrom(input.speed, base.speed, layerRanges.speed),
    color: colorFrom(input.color, base.color),
    glowColor: colorFrom(input.glowColor, base.glowColor),
    naturalColors: booleanFrom(input.naturalColors, base.naturalColors),
    glow: numberFrom(input.glow, base.glow, layerRanges.glow),
    blur: numberFrom(input.blur, base.blur, layerRanges.blur),
  };
}

export function validateSettings(
  value: unknown,
  base = defaultSettings,
): Settings {
  const input = record(value);
  const settings = { ...base };
  for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
    settings[key] = numberFrom(input[key], base[key], ranges[key]);
  }
  settings.background = colorFrom(input.background, base.background);
  settings.horizon = colorFrom(input.horizon, base.horizon);
  settings.mode = optionFrom(input.mode, modes, base.mode);
  settings.quality = optionFrom(input.quality, qualities, base.quality);
  settings.reduced = booleanFrom(input.reduced, base.reduced);
  settings.lowIntensity = booleanFrom(input.lowIntensity, base.lowIntensity);
  return settings;
}

export function validateScene(value: unknown, fallback: Scene): Scene {
  const input = record(value);
  const source = Array.isArray(input.layers)
    ? input.layers.slice(0, MAX_LAYERS)
    : fallback.layers;
  const ids = new Set<string>();
  const layers = source.map((entry, index) => {
    const value = record(entry).id;
    let id =
      typeof value === "string" && /^[a-z\d_-]{1,56}$/i.test(value)
        ? value
        : "";
    if (!id || ids.has(id)) {
      id = `layer-${index}`;
      while (ids.has(id)) id += "-";
    }
    ids.add(id);
    return validateLayer(entry, id);
  });
  return {
    version: VERSION,
    name: textFrom(input.name, fallback.name, 60),
    preset: optionFrom(input.preset, presets, fallback.preset),
    seed: textFrom(input.seed, fallback.seed, 64),
    settings: validateSettings(input.settings, fallback.settings),
    layers,
  };
}

export function moveLayer(layers: Layer[], id: string, direction: -1 | 1) {
  const index = layers.findIndex((layer) => layer.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= layers.length) return layers;
  const reordered = layers.slice();
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  return reordered;
}

export function makeId() {
  return `layer-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
}
