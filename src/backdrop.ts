import { clamp, type Layer, type Scene } from "./config";
import { fractal, makeNoise, randomFrom, rgb, rgba } from "./generation";
import { compositions } from "./presets";

export function surface(width: number, height = width) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is unavailable");
  return { canvas, ctx };
}

export function halo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  opacity: number,
) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, rgba(color, opacity));
  gradient.addColorStop(0.19, rgba(color, opacity * 0.54));
  gradient.addColorStop(0.47, rgba(color, opacity * 0.17));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function nebulaTexture(scene: Scene, layer: Layer, width: number) {
  const height = Math.round(width * 0.67);
  const { canvas, ctx } = surface(width, height);
  const image = ctx.createImageData(width, height);
  const art = compositions[scene.preset];
  const noise = makeNoise(`${scene.seed}/${layer.id}/clouds`);
  const random = randomFrom(scene.seed);
  const offset = random() * 31;
  const angle = art.angle + (random() - 0.5) * 0.16;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const color = rgb(layer.color);
  const light = rgb(layer.glowColor);
  const cool = rgb(scene.preset === "purple-nebula" ? "#4746bb" : layer.color);

  for (let y = 0; y < height; y++) {
    const v = y / height - 0.51;
    for (let x = 0; x < width; x++) {
      const u = x / width - 0.5;
      const a = u * cos + v * sin * 0.76;
      const b = v * cos - u * sin * 1.33;
      const warpX = fractal(noise, a * 3.8 + offset, b * 4.8 + 2, 3) - 0.5;
      const warpY = fractal(noise, a * 3.1 + 9, b * 4.1 + offset, 3) - 0.5;
      const px = a * 9.6 + warpX * 3.7 + offset;
      const py = b * 10.8 + warpY * 4.2;
      const detail = fractal(noise, px, py, 5);
      const threads = fractal(noise, px * 1.55 + 8, py * 2.25 - 5, 4);
      const turbulence = Math.abs(threads - 0.53);
      const curl = Math.sin(a * 6.3 + 0.7) * 0.15;
      let envelope: number;

      switch (art.art) {
        case "band":
          envelope = 0.98 * Math.exp(-Math.abs(b + warpY * 0.52) * 5.6) + 0.08;
          break;
        case "spiral": {
          const radius = Math.hypot(a, b * 1.67);
          const theta = Math.atan2(b * 1.67, a);
          envelope =
            Math.exp(-radius * 1.8) *
            (0.64 + 0.42 * Math.cos(theta * 2 + radius * 17 + warpX * 4));
          break;
        }
        case "rings":
          envelope = 0.72 * Math.exp(-Math.abs(b + curl + warpY * 0.5) * 4.1);
          break;
        case "quiet":
          envelope = 0.44 * Math.exp(-Math.abs(b + curl * 1.2) * 3.2);
          break;
        case "tunnel": {
          const radius = Math.hypot(u, v * 0.85);
          envelope =
            Math.min(1, radius * 2.9) *
            (0.53 + 0.46 * Math.cos(Math.atan2(v, u) * 3 + radius * 11));
          break;
        }
        default: {
          const ridge = b + curl + warpY * 0.56 - 0.015;
          const plume = 0.13 + 0.19 * Math.sin(a * 5.5);
          envelope =
            0.93 * Math.exp(-Math.abs(ridge - plume) * 4.3) +
            0.75 * Math.exp(-Math.abs(ridge + 0.18) * 7.1) +
            0.13 * Math.exp(-Math.abs(a) * 3);
        }
      }

      const grain = noise(x * 0.81, y * 0.87) * 0.055;
      const sculpted = detail * 0.94 + (0.27 - turbulence) * 0.61 + grain;
      const fade = 1 - clamp((u * u * 1.38 + v * v * 0.88) * 0.88, 0, 0.68);
      const cloud =
        clamp((sculpted - 0.29) * 1.95, 0, 1) ** 1.62 * envelope * fade;
      const filament =
        clamp((sculpted - 0.52) * 3.8, 0, 1) ** 1.9 * Math.min(1, envelope);
      const hue = clamp((b + warpX * 0.46 + detail * 0.36 + 0.13) * 1.5, 0, 1);
      const index = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const base = cool[channel] + (color[channel] - cool[channel]) * hue;
        image.data[index + channel] =
          base * (0.63 + cloud * 0.47) +
          (light[channel] - base * 0.68) * filament * 0.86;
      }
      image.data[index + 3] =
        255 * clamp(cloud * 1.65 + filament * 0.28, 0, 0.96);
    }
  }

  ctx.putImageData(image, 0, 0);
  return canvas;
}

type PlanetKind = "eclipse" | "gas" | "ice" | "rock" | "sun";
interface PlanetSpec {
  x: number;
  y: number;
  radius: number;
  kind: PlanetKind;
  tint: string;
  light: string;
  rings?: boolean;
}
export interface Body {
  x: number;
  y: number;
  radius: number;
  image: HTMLCanvasElement;
}

function ellipseStroke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  angle: number,
  stroke: string,
  line: number,
  start = 0,
  end = 2 * Math.PI,
) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.ellipse(x, y, width, height, angle, start, end);
  ctx.stroke();
}

function planetImage(
  scene: Scene,
  layer: Layer,
  spec: PlanetSpec,
  size: number,
  index: number,
) {
  const { canvas, ctx } = surface(size);
  const center = size / 2;
  const radius = Math.round(size / 4);
  const { kind, tint, light, rings } = spec;
  const noise = makeNoise(`${scene.seed}/${layer.id}/planet/${index}`);
  const color = rgb(tint);
  const rim = rgb(light);

  halo(
    ctx,
    center,
    center,
    radius * (kind === "sun" ? 1.96 : 1.6),
    light,
    kind === "sun" ? 0.58 : 0.18,
  );
  if (rings) {
    for (let i = 0; i < 24; i++) {
      const band = radius * (1.18 + i * 0.025);
      ellipseStroke(
        ctx,
        center,
        center,
        band,
        band * 0.32,
        -0.22,
        rgba(light, 0.07 + noise(i * 0.51, 4) * 0.38),
        radius * 0.015,
      );
    }
  }

  const sphere = surface(radius * 2);
  const image = sphere.ctx.createImageData(radius * 2, radius * 2);
  for (let y = 0; y < radius * 2; y++) {
    for (let x = 0; x < radius * 2; x++) {
      const nx = (x + 0.5 - radius) / radius;
      const ny = (y + 0.5 - radius) / radius;
      const distance = nx * nx + ny * ny;
      if (distance > 1) continue;
      const z = Math.sqrt(1 - distance);
      const sampleX = Math.atan2(nx, z) * 2.6 + 12;
      const sampleY = Math.asin(ny) * 4.3 + 5;
      const texture = fractal(noise, sampleX * 1.7, sampleY * 1.7, 4);
      const lambert = Math.max(
        0,
        nx * 0.65 - ny * 0.55 + z * (kind === "eclipse" ? -0.75 : 0.48),
      );
      const bands =
        0.78 +
        0.21 * Math.sin(sampleY * 6.2 + sampleX * 0.48 + texture * 4) +
        0.15 * Math.sin(sampleY * 14);
      const grain =
        kind === "gas"
          ? bands * (0.62 + texture * 0.56)
          : 0.19 + texture * 1.22;
      const atmosphere = (1 - z) ** 4 * (lambert ** 1.2 + 0.06);
      const brightness =
        kind === "sun"
          ? 0.83 + texture * 0.62
          : 0.045 + lambert ** 1.3 * (kind === "eclipse" ? 0.32 : 1.1);
      const pixel = (y * radius * 2 + x) * 4;
      for (let c = 0; c < 3; c++) {
        image.data[pixel + c] =
          3 +
          color[c] * grain * brightness +
          rim[c] * atmosphere * (kind === "eclipse" ? 1.4 : 0.72);
      }
      image.data[pixel + 3] =
        255 * clamp((1 - Math.sqrt(distance)) * radius, 0, 1);
    }
  }
  sphere.ctx.putImageData(image, 0, 0);
  ctx.drawImage(sphere.canvas, center - radius, center - radius);

  if (rings) {
    for (let i = 0; i < 24; i++) {
      const band = radius * (1.18 + i * 0.025);
      ellipseStroke(
        ctx,
        center,
        center,
        band,
        band * 0.32,
        -0.22,
        rgba(light, 0.09 + noise(i * 0.51, 4) * 0.46),
        radius * 0.015,
        0,
        Math.PI,
      );
    }
  }
  if (kind === "eclipse") {
    ellipseStroke(
      ctx,
      center,
      center,
      radius * 0.996,
      radius * 0.996,
      0,
      rgba(light, 0.68),
      radius * 0.008,
      -1.76,
      0.26,
    );
    halo(
      ctx,
      center + radius * 0.59,
      center - radius * 0.8,
      radius * 0.6,
      light,
      0.34,
    );
  }
  return canvas;
}

function blackHole(layer: Layer, size: number) {
  const { canvas, ctx } = surface(size);
  const c = size / 2;
  const r = size / 5.9;
  halo(ctx, c, c, r * 2.75, layer.color, 0.69);
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 36; i++) {
    const offset = i / 36;
    const light = 0.22 * (1 - offset) + 0.06 * Math.sin(i) ** 2;
    ellipseStroke(
      ctx,
      c,
      c,
      r * (1.04 + offset * 1.65),
      r * (0.3 + offset * 0.16),
      -0.2,
      rgba(offset < 0.29 ? layer.glowColor : layer.color, light),
      r * 0.024,
    );
    ellipseStroke(
      ctx,
      c,
      c + r * 0.05,
      r * (0.93 + offset * 0.65),
      r * (0.86 + offset * 0.87),
      -0.16,
      rgba(layer.glowColor, light * 0.6),
      r * 0.023,
      Math.PI * 1.04,
      Math.PI * 1.97,
    );
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.beginPath();
  ctx.arc(c, c, r * 0.94, 0, Math.PI * 2);
  ctx.fillStyle = "#030207";
  ctx.fill();
  for (let i = 0; i < 10; i++) {
    ellipseStroke(
      ctx,
      c,
      c,
      r * (1.04 + i * 0.078),
      r * (0.25 + i * 0.023),
      -0.2,
      rgba(layer.glowColor, 0.48 - i * 0.035),
      r * 0.017,
      -0.12,
      Math.PI + 0.18,
    );
  }
  ellipseStroke(
    ctx,
    c,
    c,
    r * 0.94,
    r * 0.94,
    0,
    rgba(layer.glowColor, 0.58),
    r * 0.017,
    -3.12,
    -0.2,
  );
  return canvas;
}

function galaxy(scene: Scene, layer: Layer, size: number) {
  const { canvas, ctx } = surface(size);
  const random = randomFrom(`${scene.seed}/${layer.id}/spiral`);
  const center = size / 2;
  ctx.translate(center, center);
  ctx.rotate(-0.37);
  ctx.scale(1, 0.49);
  halo(ctx, 0, 0, size * 0.47, layer.color, 0.54);
  halo(ctx, 0, 0, size * 0.19, layer.glowColor, 0.72);
  for (let i = 0; i < 5200; i++) {
    const radius = random() ** 1.5 * size * 0.47;
    const twist =
      (radius / size) * 15 +
      ((i % 3) * Math.PI * 2) / 3 +
      (random() - 0.5) * (0.3 + radius / size);
    const x = Math.cos(twist) * radius;
    const y = Math.sin(twist) * radius;
    ctx.fillStyle = rgba(
      i % 4 ? layer.glowColor : "#fff1de",
      (1 - (radius / size) * 1.4) * (0.07 + random() * 0.46),
    );
    const dot = Math.max(0.6, (size / 380) * random());
    ctx.fillRect(x, y, dot, dot);
  }
  return canvas;
}

export function bodyTextures(scene: Scene, layer: Layer, size: number): Body[] {
  const { color, glowColor } = layer;
  if (scene.preset === "black-hole")
    return [{ x: 0.57, y: 0.45, radius: 0.49, image: blackHole(layer, size) }];
  if (scene.preset === "deep-space" && layer.id === "bodies")
    return [
      { x: 0.57, y: 0.45, radius: 0.44, image: galaxy(scene, layer, size) },
    ];
  let specs: PlanetSpec[];
  switch (scene.preset) {
    case "solar-system":
      specs = [
        {
          x: 0.22,
          y: 0.43,
          radius: 0.12,
          kind: "sun",
          tint: "#ffc46f",
          light: glowColor,
        },
        {
          x: 0.55,
          y: 0.49,
          radius: 0.064,
          kind: "rock",
          tint: "#8d9fae",
          light: "#cfdeff",
        },
        {
          x: 0.71,
          y: 0.47,
          radius: 0.17,
          kind: "gas",
          tint: "#d49472",
          light: glowColor,
          rings: true,
        },
        {
          x: 0.88,
          y: 0.37,
          radius: 0.039,
          kind: "rock",
          tint: "#aa7768",
          light: glowColor,
        },
      ];
      break;
    case "interstellar":
      specs = [
        {
          x: 0.61,
          y: 0.45,
          radius: 0.26,
          kind: "gas",
          tint: color,
          light: glowColor,
          rings: true,
        },
        {
          x: 0.28,
          y: 0.58,
          radius: 0.073,
          kind: "ice",
          tint: "#749eb8",
          light: "#c6edff",
        },
      ];
      break;
    default:
      specs = [
        {
          x: 0.59,
          y: 0.47,
          radius: 0.205,
          kind: "eclipse",
          tint: color,
          light: glowColor,
        },
        {
          x: 0.79,
          y: 0.56,
          radius: 0.044,
          kind: "rock",
          tint: "#ac87c0",
          light: glowColor,
        },
      ];
  }
  if (layer.id !== "bodies") {
    const random = randomFrom(`${scene.seed}/${layer.id}`);
    specs = [
      {
        x: 0.2 + random() * 0.6,
        y: 0.24 + random() * 0.49,
        radius: 0.09 + random() * 0.13,
        kind: "gas",
        tint: color,
        light: glowColor,
      },
    ];
  }
  return specs.map((spec, index) => ({
    ...spec,
    image: planetImage(
      scene,
      layer,
      spec,
      index ? Math.max(128, size >> 1) : size,
      index,
    ),
  }));
}
