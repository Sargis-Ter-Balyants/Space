import {
  bodyTextures,
  halo,
  nebulaTexture,
  surface,
  type Body,
} from "./backdrop";
import { clamp, type Layer, type Scene } from "./config";
import {
  generateParticles,
  hash,
  particleCounts,
  rgba,
  STAR_STRIDE,
  starColors,
  wrap,
} from "./generation";
import { meteorAge, projectedStar, type Frame } from "./motion";

interface LayerCache {
  signature: string;
  particles?: Float32Array;
  spriteSignature?: string;
  cloud?: HTMLCanvasElement;
  bodies?: Body[];
  sprites?: HTMLCanvasElement[];
  glint?: HTMLCanvasElement;
}

const textureWidths = [384, 576, 768, 1152];
const particleFactors = [0.55, 0.78, 1, 1];

function starSprite(
  color: string,
  glowColor: string,
  glow: number,
  blur: number,
  glint = false,
) {
  const { canvas, ctx } = surface(64);
  halo(ctx, 32, 32, 31, glowColor, glow * 0.45);
  const core = ctx.createRadialGradient(32, 32, 0, 32, 32, 10 + blur * 8);
  core.addColorStop(0, "#ffffff");
  core.addColorStop(0.15, color);
  core.addColorStop(0.39, rgba(color, 0.69));
  core.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = core;
  ctx.fillRect(13, 13, 38, 38);
  if (glint) {
    for (const rotation of [0, Math.PI * 0.5]) {
      ctx.save();
      ctx.translate(32, 32);
      ctx.rotate(rotation);
      const beam = ctx.createLinearGradient(-30, 0, 30, 0);
      beam.addColorStop(0, rgba(color, 0));
      beam.addColorStop(0.42, rgba(color, 0.46));
      beam.addColorStop(0.5, "#ffffff");
      beam.addColorStop(0.58, rgba(color, 0.46));
      beam.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(0, -1.4);
      ctx.lineTo(30, 0);
      ctx.lineTo(0, 1.4);
      ctx.fill();
      ctx.restore();
    }
  }
  return canvas;
}

export class SceneRenderer {
  private cache = new Map<string, LayerCache>();
  private counts: number[] = [];
  private lastScene?: Scene;
  private lastQuality = -1;

  clear() {
    this.cache.clear();
    this.lastScene = undefined;
    this.counts = [];
  }

  getParticles(id: string) {
    return this.cache.get(id)?.particles;
  }

  prepare(scene: Scene, quality: number) {
    if (this.lastScene === scene && this.lastQuality === quality) return;
    for (const id of this.cache.keys()) {
      if (!scene.layers.some((layer) => layer.id === id)) this.cache.delete(id);
    }
    this.counts = particleCounts(scene, particleFactors[quality]);
    const textureSize = textureWidths[quality];
    for (const layer of scene.layers) {
      if (layer.visible && layer.opacity > 0)
        this.prepareLayer(scene, layer, textureSize);
    }
    this.lastScene = scene;
    this.lastQuality = quality;
  }

  private prepareLayer(scene: Scene, layer: Layer, textureSize: number) {
    const cached = this.cache.get(layer.id);
    if (layer.type === "stars" || layer.type === "dust") {
      const signature = JSON.stringify([
        scene.seed,
        layer.type,
        layer.count,
        layer.minRadius,
        layer.maxRadius,
      ]);
      const spriteSignature = JSON.stringify([
        layer.naturalColors,
        layer.color,
        layer.glowColor,
        layer.glow,
        layer.blur,
      ]);
      if (
        cached?.signature === signature &&
        cached.spriteSignature === spriteSignature
      )
        return;
      const palette =
        layer.naturalColors && layer.type === "stars"
          ? starColors
          : [layer.color];
      this.cache.set(layer.id, {
        signature,
        spriteSignature,
        particles:
          cached?.signature === signature
            ? cached.particles
            : generateParticles(scene.seed, layer),
        sprites: palette.map((color) =>
          starSprite(color, layer.glowColor, layer.glow, layer.blur),
        ),
        glint: starSprite(
          palette[0],
          layer.glowColor,
          layer.glow,
          layer.blur,
          true,
        ),
      });
      return;
    }
    const signature = JSON.stringify([
      scene.seed,
      scene.preset,
      textureSize,
      layer.type,
      layer.color,
      layer.glowColor,
    ]);
    if (cached?.signature === signature) return;
    const entry: LayerCache = { signature };
    if (layer.type === "nebula")
      entry.cloud = nebulaTexture(scene, layer, textureSize);
    if (layer.type === "planet")
      entry.bodies = bodyTextures(scene, layer, textureSize);
    this.cache.set(layer.id, entry);
  }

  private background?: CanvasGradient;
  private backgroundKey = "";

  draw(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scene: Scene,
    frame: Frame,
    quality: number,
    reduced = false,
  ) {
    this.prepare(scene, quality);
    const settings = scene.settings;
    const backgroundKey = `${width}/${height}/${settings.background}/${settings.horizon}`;
    if (backgroundKey !== this.backgroundKey) {
      this.background = ctx.createLinearGradient(0, 0, width, height);
      this.background.addColorStop(0, settings.background);
      this.background.addColorStop(0.59, settings.horizon);
      this.background.addColorStop(1, settings.background);
      this.backgroundKey = backgroundKey;
    }
    ctx.fillStyle = this.background ?? settings.background;
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width, height);
    const dim = settings.lowIntensity ? 0.62 : 1;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(frame.zoom, frame.zoom);
    ctx.translate(-width / 2, -height / 2);

    for (const [index, layer] of scene.layers.entries()) {
      const cached = this.cache.get(layer.id);
      if (!layer.visible || !layer.opacity || !cached) continue;
      const offset =
        scale * layer.speed * settings.depth * settings.parallax * 0.15;
      const x = frame.x * offset;
      const y = frame.y * offset;
      if (cached.cloud) {
        ctx.globalAlpha = clamp(layer.opacity * settings.nebula * dim, 0, 1);
        const cloud = cached.cloud;
        const fit = Math.max(
          (width * 1.15) / cloud.width,
          (height * 1.15) / cloud.height,
        );
        const w = cloud.width * fit;
        const h = cloud.height * fit;
        ctx.drawImage(cloud, (width - w) / 2 + x, (height - h) / 2 + y, w, h);
      } else if (cached.bodies) {
        ctx.globalAlpha = layer.opacity * (settings.lowIntensity ? 0.82 : 1);
        for (const body of cached.bodies) {
          // Bring the composition toward center in portrait without changing the scene.
          const anchor =
            width < height * 1.1 ? 0.5 + (body.x - 0.5) * 0.74 : body.x;
          const radius = body.radius * scale * 2;
          ctx.drawImage(
            body.image,
            width * anchor + x - radius,
            height * body.y + y - radius,
            radius * 2,
            radius * 2,
          );
        }
      } else if (cached.particles && cached.sprites) {
        this.stars(
          ctx,
          width,
          height,
          scene,
          frame,
          layer,
          cached,
          this.counts[index],
          x,
          y,
          dim,
          reduced,
        );
      } else if (
        layer.type === "meteors" &&
        !reduced &&
        !settings.lowIntensity
      ) {
        this.meteors(ctx, width, height, scene, frame.time, layer, x, y);
      }
    }
    ctx.restore();
  }

  private stars(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scene: Scene,
    frame: Frame,
    layer: Layer,
    cache: LayerCache,
    count: number,
    offsetX: number,
    offsetY: number,
    dim: number,
    reduced: boolean,
  ) {
    const particles = cache.particles;
    const sprites = cache.sprites;
    if (!particles || !sprites) return;
    const settings = scene.settings;
    const flight = settings.mode === "flight";
    const dust = layer.type === "dust";
    const glow = settings.glow * layer.glow * dim;
    const px = width + 34;
    const py = height + 34;
    const size = Math.max(0.73, Math.min(width, height) / 630);
    const light = layer.opacity * settings.brightness * dim;
    const twinkle =
      reduced || settings.lowIntensity ? 0 : settings.twinkle * 0.29;
    const dustY = scene.preset === "milky-way" ? 0.28 : 0.45;

    for (
      let i = 0;
      i < count * STAR_STRIDE && i < particles.length;
      i += STAR_STRIDE
    ) {
      const u = particles[i];
      const v = dust
        ? 0.53 + (particles[i + 1] - 0.5) * 0.5 - (u - 0.5) * dustY
        : particles[i + 1];
      const star = flight
        ? projectedStar(u, v, particles[i + 7], frame, settings.mode)
        : undefined;
      const x = wrap((star?.x ?? u) * px + offsetX, px) - 17;
      const y = wrap((star?.y ?? v) * py + offsetY, py) - 17;
      const radius =
        particles[i + 2] * size * (star ? clamp(star.scale, 0.58, 1.7) : 1);
      const flicker = twinkle
        ? 1 -
          twinkle +
          twinkle * Math.sin(frame.time * particles[i + 5] + particles[i + 4])
        : 1;
      const alpha = light * (particles[i + 3] + radius * 0.11) * flicker;
      const index = sprites.length > 1 ? particles[i + 6] : 0;
      const sprite = sprites[index];
      if (
        star &&
        star.stretch > 0.017 &&
        !reduced &&
        !settings.lowIntensity &&
        settings.speed > 0
      ) {
        const tailX = (x - width / 2) * star.stretch;
        const tailY = (y - height / 2) * star.stretch;
        ctx.strokeStyle = sprites.length > 1 ? starColors[index] : layer.color;
        ctx.lineWidth = Math.min(2.2, radius * 0.75);
        ctx.globalAlpha = clamp(alpha * 0.47, 0, 1);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - tailX, y - tailY);
        ctx.stroke();
      }

      ctx.globalAlpha = clamp(alpha, 0, 1);
      if (radius < 0.85 || glow < 0.06) {
        ctx.fillStyle = sprites.length > 1 ? starColors[index] : layer.color;
        const diameter = Math.max(0.62, radius * (dust ? 1.5 : 1.48));
        ctx.fillRect(
          x - diameter * 0.5,
          y - diameter * 0.5,
          diameter,
          diameter,
        );
      } else {
        const glint = !dust && radius > 1.03 && particles[i + 3] > 0.65;
        const diameter = radius * (glint ? 12 + glow * 10 : 5 + glow * 7);
        ctx.drawImage(
          glint && cache.glint ? cache.glint : sprite,
          x - diameter / 2,
          y - diameter / 2,
          diameter,
          diameter,
        );
      }
    }
  }

  private meteors(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    scene: Scene,
    time: number,
    layer: Layer,
    x: number,
    y: number,
  ) {
    const seed = hash(`${scene.seed}/${layer.id}`);
    const event = meteorAge(time, scene.settings.meteors, (seed % 100) / 100);
    if (!event) return;
    const path = hash(`${seed}/${event.cycle}`);
    const progress = event.progress;
    const length = width * 0.16;
    const headX =
      width * (0.12 + (path % 79) / 125) +
      progress * width * 0.42 * layer.speed +
      x;
    const headY =
      height * (0.04 + (path % 113) / 170) +
      progress * height * 0.37 * layer.speed +
      y;
    const gradient = ctx.createLinearGradient(
      headX - length,
      headY - length * 0.26,
      headX,
      headY,
    );
    gradient.addColorStop(0, rgba(layer.color, 0));
    gradient.addColorStop(0.78, rgba(layer.color, 0.3));
    gradient.addColorStop(1, "#fff8ff");
    ctx.globalAlpha = Math.sin(Math.PI * progress) * layer.opacity * 0.85;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(headX - length, headY - length * 0.26);
    ctx.lineTo(headX, headY - 0.6);
    ctx.lineTo(headX + 1, headY + 0.4);
    ctx.lineTo(headX, headY + 1);
    ctx.fill();
  }
}
