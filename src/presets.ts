import {
  defaultSettings,
  newLayer,
  VERSION,
  type Layer,
  type LayerType,
  type Preset,
  type Scene,
  type Settings,
} from "./config";

export interface Composition {
  title: string;
  description: string;
  art: "cloud" | "band" | "spiral" | "quiet" | "rings" | "tunnel";
  accent: string;
  bright: string;
  angle: number;
  seed: string;
  settings: Partial<Settings>;
}

export const compositions: Record<Preset, Composition> = {
  "deep-space": {
    title: "Deep Space",
    description: "An open starfield beyond a distant spiral galaxy.",
    art: "quiet",
    accent: "#5149ba",
    bright: "#9bafff",
    angle: -0.38,
    seed: "APHELION-042",
    settings: { background: "#040610", horizon: "#0b1533", nebula: 0.68 },
  },
  "milky-way": {
    title: "Milky Way",
    description: "A bright ribbon of stars threaded with dust lanes.",
    art: "band",
    accent: "#6b779e",
    bright: "#eec19d",
    angle: -0.19,
    seed: "SAGITTARIUS-207",
    settings: { background: "#080913", horizon: "#252139", density: 1.35 },
  },
  "purple-nebula": {
    title: "Purple Nebula",
    description: "Violet clouds, newborn stars, and a world in shadow.",
    art: "cloud",
    accent: "#7d45de",
    bright: "#f2a9ef",
    angle: -0.43,
    seed: "NEBULA-1984",
    settings: {},
  },
  interstellar: {
    title: "Interstellar Journey",
    description: "Glide past a blue giant and a quiet ice moon.",
    art: "cloud",
    accent: "#217ebc",
    bright: "#96effe",
    angle: 0.39,
    seed: "KEPLER-186",
    settings: {
      background: "#020a15",
      horizon: "#073349",
      speed: 0.67,
      parallax: 0.8,
    },
  },
  "solar-system": {
    title: "Solar System",
    description: "An amber sun, ringed world, and neighboring planets.",
    art: "rings",
    accent: "#a05e34",
    bright: "#ffd49e",
    angle: -0.18,
    seed: "SOL-256",
    settings: {
      background: "#0e0810",
      horizon: "#341a23",
      nebula: 0.75,
      speed: 0.22,
    },
  },
  "black-hole": {
    title: "Black Hole",
    description: "A dark silhouette bends the light of an accretion disk.",
    art: "rings",
    accent: "#974127",
    bright: "#ffd4a5",
    angle: -0.21,
    seed: "HORIZON-087",
    settings: { background: "#09050d", horizon: "#221220", glow: 1.05 },
  },
  "cosmic-dust": {
    title: "Cosmic Dust",
    description: "Soft rose and copper clouds caught in starlight.",
    art: "spiral",
    accent: "#b74474",
    bright: "#f7b2a1",
    angle: -0.52,
    seed: "CARINA-044",
    settings: { background: "#0d0818", horizon: "#32131f", density: 0.8 },
  },
  hyperspace: {
    title: "Hyperspace",
    description: "A neon star corridor with a sweeping sense of depth.",
    art: "tunnel",
    accent: "#3159cd",
    bright: "#7ee6ff",
    angle: -0.24,
    seed: "TRANSIT-101",
    settings: {
      background: "#030817",
      horizon: "#0e1b52",
      mode: "flight",
      speed: 0.64,
      meteors: 0,
    },
  },
};

function layer(id: string, type: LayerType, data: Partial<Layer>) {
  return { ...newLayer(id, type), ...data };
}

export function makePreset(preset: Preset = "purple-nebula"): Scene {
  const art = compositions[preset];
  const bodies =
    preset !== "cosmic-dust" &&
    preset !== "milky-way" &&
    preset !== "hyperspace";
  return {
    version: VERSION,
    name: art.title,
    preset,
    seed: art.seed,
    settings: { ...defaultSettings, ...art.settings },
    layers: [
      layer("atmosphere", "nebula", {
        name: "Nebula clouds",
        opacity: 1,
        speed: 0.18,
        color: art.accent,
        glowColor: art.bright,
      }),
      layer("far", "stars", {
        name: "Distant stars",
        count: 600,
        minRadius: 0.2,
        maxRadius: 0.82,
        opacity: 0.73,
        speed: 0.35,
      }),
      layer("dust", "dust", {
        name: "Cosmic dust",
        count: 580,
        minRadius: 0.18,
        maxRadius: 0.75,
        opacity: 0.45,
        speed: 0.46,
        color: art.bright,
      }),
      layer("mid", "stars", {
        name: "Main star field",
        count: 410,
        minRadius: 0.27,
        maxRadius: 1.55,
        opacity: 0.95,
        speed: 0.65,
      }),
      layer("near", "stars", {
        name: "Foreground stars",
        count: 33,
        minRadius: 0.7,
        maxRadius: 2.1,
        opacity: 1,
        speed: 1,
        glow: 1.1,
      }),
      ...(bodies
        ? [
            layer("bodies", "planet", {
              name:
                preset === "deep-space" ? "Distant galaxy" : "Celestial bodies",
              opacity: 1,
              speed: 0.52,
              color: art.accent,
              glowColor: art.bright,
            }),
          ]
        : []),
      layer("meteors", "meteors", {
        name: "Shooting stars",
        color: art.bright,
      }),
    ],
  };
}

export const defaultScene = makePreset();
