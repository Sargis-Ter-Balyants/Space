import { clamp, MAX_PARTICLES, type Layer, type Scene } from "./config";

export function hash(text: string) {
  let state = 2166136261;
  for (let i = 0; i < text.length; i++)
    state = Math.imul(state ^ text.charCodeAt(i), 16777619);
  return state >>> 0;
}

export function randomFrom(seed: string) {
  let state = hash(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrap(value: number, size: number) {
  return ((value % size) + size) % size;
}

export function rgb(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255] as const;
}

export function rgba(hex: string, alpha: number) {
  return `rgba(${rgb(hex).join(",")},${clamp(alpha, 0, 1)})`;
}

export function makeNoise(seed: string) {
  const random = randomFrom(seed);
  const field = Float32Array.from({ length: 4096 }, random);
  return (x: number, y: number) => {
    const left = Math.floor(x);
    const top = Math.floor(y);
    const fx = x - left;
    const fy = y - top;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = field[(left & 63) + (top & 63) * 64];
    const b = field[((left + 1) & 63) + (top & 63) * 64];
    const c = field[(left & 63) + ((top + 1) & 63) * 64];
    const d = field[((left + 1) & 63) + ((top + 1) & 63) * 64];
    return a + (b - a) * u + (c - a + (d - c - b + a) * u) * v;
  };
}

export function fractal(
  noise: ReturnType<typeof makeNoise>,
  x: number,
  y: number,
  octaves: number,
) {
  let result = 0;
  let weight = 0.5;
  for (let i = 0; i < octaves; i++) {
    result += noise(x, y) * weight;
    weight *= 0.51;
    const nextX = x * 1.77 - y * 1.14 + 17;
    y = x * 1.14 + y * 1.77 + 9;
    x = nextX;
  }
  return result;
}

export const STAR_STRIDE = 8;
export const starColors = [
  "#e2e9ff",
  "#a9c6ff",
  "#ffdbb9",
  "#ffc6bf",
  "#d6d4ff",
];

export function generateParticles(seed: string, layer: Layer) {
  const random = randomFrom(`${seed}/${layer.id}/${layer.type}`);
  const count = Math.ceil(layer.count * 1.6);
  const result = new Float32Array(count * STAR_STRIDE);
  for (let i = 0; i < result.length; i += STAR_STRIDE) {
    result[i] = random();
    result[i + 1] = random();
    result[i + 2] =
      layer.minRadius + (layer.maxRadius - layer.minRadius) * random() ** 2.1;
    result[i + 3] = 0.29 + 0.71 * random() ** 1.7;
    result[i + 4] = random() * Math.PI * 2;
    result[i + 5] = 0.28 + random() * 1.15;
    const color = random();
    result[i + 6] =
      color < 0.55
        ? 0
        : color < 0.76
          ? 1
          : color < 0.91
            ? 2
            : color < 0.96
              ? 3
              : 4;
    result[i + 7] = 0.18 + random() * 0.81;
  }
  return result;
}

export function particleCounts(
  scene: Scene,
  factor: number,
  limit = MAX_PARTICLES,
) {
  const counts = scene.layers.map((layer) =>
    layer.visible &&
    layer.opacity > 0 &&
    (layer.type === "stars" || layer.type === "dust")
      ? Math.round(layer.count * scene.settings.density * factor)
      : 0,
  );
  const total = counts.reduce((sum, count) => sum + count, 0);
  return counts.map((count) =>
    total > limit ? Math.floor((count * limit) / total) : count,
  );
}
