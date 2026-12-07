import {
  MAX_SCENES,
  MAX_SCENE_BYTES,
  record,
  validateScene,
  VERSION,
  type Scene,
} from "./config";
import { defaultScene } from "./presets";

export const STORAGE_KEY = "asterism-studio:v1";

export interface Library {
  version: typeof VERSION;
  current: Scene;
  saved: Scene[];
}

const emptyLibrary = (): Library => ({
  version: VERSION,
  current: defaultScene,
  saved: [],
});

function readScene(raw: unknown): Scene {
  const input = record(raw);
  if (input.version !== VERSION)
    throw new Error("This scene version is unsupported.");
  if (
    typeof input.seed !== "string" ||
    !input.seed.trim() ||
    !Array.isArray(input.layers) ||
    !Object.keys(record(input.settings)).length
  ) {
    throw new Error("This file is missing scene settings, a seed, or layers.");
  }
  return validateScene(input, defaultScene);
}

export function importScene(text: string) {
  if (new TextEncoder().encode(text).byteLength > MAX_SCENE_BYTES)
    throw new Error("Scene files must be 64 KB or smaller.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file contains invalid JSON.");
  }
  return readScene(data);
}

export function serializeScene(scene: Scene) {
  return JSON.stringify(validateScene(scene, defaultScene), null, 2) + "\n";
}

export function loadLibrary(storage: Pick<Storage, "getItem">): Library {
  try {
    const text = storage.getItem(STORAGE_KEY);
    if (!text) return emptyLibrary();
    const data = record(JSON.parse(text));
    if (data.version !== VERSION) return emptyLibrary();
    const saved: Scene[] = [];
    if (Array.isArray(data.saved)) {
      for (const entry of data.saved.slice(0, MAX_SCENES)) {
        try {
          saved.push(readScene(entry));
        } catch {
          /* Skip damaged saved entries. */
        }
      }
    }
    return {
      version: VERSION,
      current: validateScene(data.current, defaultScene),
      saved,
    };
  } catch {
    return emptyLibrary();
  }
}

export function storeLibrary(
  storage: Pick<Storage, "setItem">,
  library: Library,
) {
  storage.setItem(STORAGE_KEY, JSON.stringify(library));
}

export function saveNamed(
  library: Library,
  scene: Scene,
  name: string,
): Library {
  const named = validateScene({ ...scene, name }, defaultScene);
  const compare = named.name.toLowerCase();
  const remaining = library.saved.filter(
    (item) => item.name.toLowerCase() !== compare,
  );
  if (remaining.length >= MAX_SCENES)
    throw new Error(
      `The library holds ${MAX_SCENES} scenes. Delete one before saving a new scene.`,
    );
  return { version: VERSION, current: named, saved: [named, ...remaining] };
}

export function download(blob: Blob, name: string, extension: string) {
  const stem = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\d]+/g, "-")
    .replace(/^-|-$/g, "");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${stem || "asterism"}.${extension}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
