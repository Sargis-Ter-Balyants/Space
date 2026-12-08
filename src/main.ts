import "./style.css";
import {
  MAX_SCENE_BYTES,
  modes,
  presets,
  ranges,
  textFrom,
  validateSettings,
  VERSION,
  type Mode,
  type Preset,
  type Scene,
  type Settings,
} from "./config";
import { Engine } from "./engine";
import { bindCamera } from "./input";
import { LayerEditor } from "./layer-editor";
import { compositions, defaultScene, makePreset } from "./presets";
import {
  download,
  importScene,
  loadLibrary,
  saveNamed,
  serializeScene,
  storeLibrary,
  type Library,
} from "./storage";
import {
  button,
  checkbox,
  colorPicker,
  element,
  get,
  icon,
  labelField,
  select,
  slider,
} from "./ui";

const modeLabels: Record<Mode, string> = {
  drift: "Auto drift",
  pointer: "Pointer parallax",
  drag: "Manual pan",
  flight: "Fly through",
};

for (const placeholder of document.querySelectorAll<HTMLElement>(
  "[data-icon]",
)) {
  placeholder.innerHTML = icon(placeholder.dataset.icon ?? "");
}

const canvas = get<HTMLCanvasElement>("space");
const stage = get("stage");
const stageTitle = get("scene-title");
const inspector = get("inspector");
const settingsToggle = get<HTMLButtonElement>("settings-button");
const collapseToggle = get<HTMLButtonElement>("close-inspector");
const dialog = get<HTMLDialogElement>("dialog");
const dialogContent = get("dialog-content");
const dialogStatus = get("dialog-status");
const notice = get("notice");
const seed = get<HTMLInputElement>("scene-seed");
const mode = get<HTMLSelectElement>("camera-mode");
const motionText = get("motion-status-text");
const play = get<HTMLButtonElement>("play");
const importFile = get<HTMLInputElement>("import-file");
const immersive = get<HTMLButtonElement>("immersive");
const fullscreen = get<HTMLButtonElement>("fullscreen");
const osMotion = matchMedia("(prefers-reduced-motion: reduce)");
const narrow = matchMedia("(max-width: 720px)");
document.documentElement.classList.toggle(
  "touch-input",
  navigator.maxTouchPoints > 0,
);

let library: Library;
let storage: Storage | undefined;
try {
  storage = localStorage;
} catch {
  /* Use an in-memory library when local storage is inaccessible. */
}
library = storage
  ? loadLibrary(storage)
  : { version: VERSION, current: defaultScene, saved: [] };
let scene = library.current;
let savedLibrary = library;
let engine: Engine | undefined;
let paused = false;
let noticeTimer = 0;
let exportBusy = false;
let collapsed = narrow.matches;

try {
  engine = new Engine(canvas, scene);
  bindCamera(canvas, engine);
} catch {
  const error = get("canvas-error");
  error.textContent = "This browser could not start Canvas 2D.";
  error.hidden = false;
}

function announce(message: string) {
  const target = dialog.open ? dialogStatus : notice;
  dialogStatus.textContent = notice.textContent = "";
  target.textContent = message;
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    target.textContent = "";
  }, 4200);
}

function persist() {
  if (!storage) return false;
  try {
    storeLibrary(storage, library);
    savedLibrary = library;
    return true;
  } catch {
    return false;
  }
}

function updateScene(next: Scene, replace = false) {
  scene = next;
  if (library.current !== scene) library = { ...library, current: scene };
  engine?.update(scene, replace);
  stageTitle.textContent = scene.name;
  get("scene-description").textContent = compositions[scene.preset].description;
  get("layer-count").textContent = String(scene.layers.length);
  for (const card of get("presets").querySelectorAll<HTMLButtonElement>(
    "button",
  )) {
    card.setAttribute(
      "aria-pressed",
      String(card.dataset.preset === scene.preset),
    );
  }
  updatePlayback();
  if (replace) renderControls();
  if (library !== savedLibrary) persist();
}

const editor = new LayerEditor(get("layer-editor"), (layers) =>
  updateScene({ ...scene, layers }),
);
const appear = get("appearance-controls");
const advanced = get("advanced-controls");
const appearanceFields = [
  ["density", "Star density"],
  ["brightness", "Brightness"],
  ["nebula", "Nebula intensity"],
  ["glow", "Stellar glow"],
  ["twinkle", "Twinkling"],
] as const;
const advancedFields = [
  ["depth", "Depth"],
  ["parallax", "Parallax strength"],
  ["speed", "Camera speed"],
  ["meteors", "Shooting stars"],
] as const;

function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  updateScene({
    ...scene,
    settings: validateSettings({ ...scene.settings, [key]: value }),
  });
}

function renderControls() {
  seed.value = scene.seed;
  mode.value = scene.settings.mode;
  appear.replaceChildren(
    ...appearanceFields.map(
      ([key, label]) =>
        slider(label, key, ranges[key], scene.settings[key], (value) =>
          setSetting(key, value),
        ).field,
    ),
  );
  const colors = element("div", "options-grid");
  colors.append(
    colorPicker(
      "Background",
      "background",
      scene.settings.background,
      (value) => setSetting("background", value),
    ),
    colorPicker("Horizon tint", "horizon", scene.settings.horizon, (value) =>
      setSetting("horizon", value),
    ),
  );
  const quality = select(
    [
      ["auto", "Auto"],
      ["high", "High"],
      ["medium", "Medium"],
      ["low", "Low"],
    ] as const,
    scene.settings.quality,
    (value) => setSetting("quality", value),
  );
  advanced.replaceChildren(
    ...advancedFields.map(
      ([key, label]) =>
        slider(label, key, ranges[key], scene.settings[key], (value) =>
          setSetting(key, value),
        ).field,
    ),
    colors,
    labelField("Graphics quality", quality, "quality"),
    checkbox("Reduce motion", scene.settings.reduced, (value) =>
      setSetting("reduced", value),
    ),
    checkbox("Low intensity", scene.settings.lowIntensity, (value) =>
      setSetting("lowIntensity", value),
    ),
  );
  editor.mount(scene.layers, true);
}

function setInspector(hide: boolean, focus = false) {
  collapsed = hide;
  inspector.hidden = collapsed;
  settingsToggle.hidden = !collapsed;
  settingsToggle.setAttribute("aria-expanded", String(!collapsed));
  get("editor").classList.toggle("collapsed", collapsed);
  if (focus) {
    if (collapsed) settingsToggle.focus();
    else {
      collapseToggle.focus({ preventScroll: true });
      if (narrow.matches) inspector.scrollIntoView({ block: "start" });
    }
  }
}

const tabs = [get("scene-tab"), get("layers-tab")];
function selectTab(index: number, focus = false) {
  for (const [i, tab] of tabs.entries()) {
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
    get(tab.getAttribute("aria-controls") ?? "").hidden = i !== index;
  }
  get("inspector-content").scrollTop = 0;
  if (focus) tabs[index].focus();
}

for (const [index, tab] of tabs.entries()) {
  tab.addEventListener("click", () => selectTab(index));
  tab.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    selectTab(
      event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index,
      true,
    );
  });
}

function updatePlayback() {
  const reduced = osMotion.matches || scene.settings.reduced;
  play.disabled = reduced || !engine;
  const label = reduced
    ? "Animation paused by reduced motion"
    : paused
      ? "Resume animation"
      : "Pause animation";
  play.setAttribute("aria-label", label);
  play.title = label;
  play.innerHTML = icon(paused || reduced ? "play" : "pause");
  motionText.textContent = reduced
    ? "Reduced motion"
    : paused
      ? "Paused"
      : modeLabels[scene.settings.mode];
  get("motion-status").classList.toggle("still", paused || reduced);
}

function togglePause() {
  if (!engine || engine.reduced) return;
  paused = !paused;
  engine.setPaused(paused);
  updatePlayback();
}

function showDialog(title: string, ...children: Node[]) {
  get("dialog-title").textContent = title;
  dialogStatus.textContent = "";
  dialogContent.replaceChildren(...children);
  if (!dialog.open) dialog.showModal();
}

function saveDialog() {
  const form = element("form");
  const name = element("input");
  name.type = "text";
  name.required = true;
  name.maxLength = 60;
  name.value = scene.name;
  const text = element(
    "p",
    "dialog-text",
    "Save a named copy in this browser. Saving with the same name replaces that copy.",
  );
  const actions = element("div", "dialog-buttons");
  const submit = element("button", "button primary", "Save scene");
  submit.type = "submit";
  actions.append(
    submit,
    button("Cancel", () => dialog.close()),
  );
  form.append(text, labelField("Scene name", name, "save-name"), actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    try {
      library = saveNamed(library, scene, name.value);
      updateScene(library.current);
      dialog.close();
      announce(
        persist()
          ? `Saved “${scene.name}”.`
          : "Saved for this session. Export JSON to keep a copy.",
      );
    } catch (error) {
      announce(
        error instanceof Error
          ? error.message
          : "The scene could not be saved.",
      );
    }
  });
  showDialog("Save scene", form);
  name.select();
}

function libraryDialog() {
  const list = element("div", "library-list");
  if (!library.saved.length)
    list.append(element("p", "dialog-text", "Saved scenes will appear here."));
  for (const saved of library.saved) {
    const row = element("div", "library-row");
    row.append(
      button(
        saved.name,
        () => {
          updateScene(saved, true);
          dialog.close();
          announce(`Opened “${saved.name}”.`);
        },
        { css: "button ghost", icon: "folder" },
      ),
      button(
        `Delete saved scene ${saved.name}`,
        () => {
          const confirm = element("div", "dialog-buttons");
          confirm.append(
            button("Delete scene", () => {
              library = {
                ...library,
                saved: library.saved.filter((item) => item !== saved),
              };
              persist();
              libraryDialog();
              announce(`Deleted “${saved.name}”.`);
            }),
            button("Cancel", libraryDialog),
          );
          showDialog(
            "Delete saved scene",
            element(
              "p",
              "dialog-text",
              `Delete “${saved.name}” from your saved scenes?`,
            ),
            confirm,
          );
        },
        { css: "icon-button", icon: "trash", iconOnly: true },
      ),
    );
    list.append(row);
  }
  const actions = element("div", "dialog-buttons");
  actions.append(
    button("Import scene", () => importFile.click(), { icon: "upload" }),
    button("Save current scene", saveDialog, { icon: "save" }),
  );
  showDialog("My scenes", list, actions);
}

function exportDialog() {
  const text = element(
    "p",
    "dialog-text",
    "Download the current canvas with a 3840 px long edge, or save the editable scene as JSON.",
  );
  const actions = element("div", "dialog-buttons");
  const png = button(
    "Download PNG",
    () => {
      if (!engine || exportBusy) return;
      exportBusy = true;
      png.disabled = true;
      png.textContent = "Rendering…";
      const name = scene.name;
      void engine
        .png()
        .then((blob) => {
          download(blob, name, "png");
          announce("PNG downloaded.");
          if (dialog.open && png.isConnected) dialog.close();
        })
        .catch(() => announce("The browser could not export this PNG."))
        .finally(() => {
          exportBusy = false;
          if (png.isConnected) {
            png.disabled = false;
            png.innerHTML = icon("download") + "Download PNG";
          }
        });
    },
    { css: "button primary", icon: "download" },
  );
  png.disabled = !engine || exportBusy;
  actions.append(
    png,
    button(
      "Download JSON",
      () => {
        download(
          new Blob([serializeScene(scene)], { type: "application/json" }),
          scene.name,
          "json",
        );
        dialog.close();
        announce("Scene JSON downloaded.");
      },
      { icon: "download" },
    ),
  );
  showDialog("Export scene", text, actions);
}

function toggleImmersive(
  next = !document.body.classList.contains("immersive"),
) {
  document.body.classList.toggle("immersive", next);
  immersive.setAttribute("aria-pressed", String(next));
  immersive.setAttribute(
    "aria-label",
    next ? "Exit distraction-free view" : "Distraction-free view",
  );
  immersive.innerHTML = icon(next ? "hidden" : "eye");
}

function choosePreset(preset?: Preset) {
  const next = makePreset(preset);
  next.settings.reduced = scene.settings.reduced;
  next.settings.lowIntensity = scene.settings.lowIntensity;
  updateScene(next, true);
}

const collection = get("presets");
for (const preset of presets) {
  const { title } = compositions[preset];
  const card = button(
    "",
    () => {
      choosePreset(preset);
      if (narrow.matches) stage.scrollIntoView({ block: "start" });
    },
    { css: "preset" },
  );
  card.dataset.preset = preset;
  const image = element("img");
  image.src = `${import.meta.env.BASE_URL}scenes/${preset}.webp`;
  image.alt = "";
  image.decoding = "async";
  const mark = element("span", "preset-current");
  mark.innerHTML = icon("check");
  card.append(image, element("span", "preset-name", title), mark);
  collection.append(card);
}

get("allmighties-back").addEventListener("click", (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (
    library !== savedLibrary &&
    !persist() &&
    !window.confirm(
      "Your scene changes could not be saved. Return to AllMighties anyway?",
    )
  ) {
    event.preventDefault();
  }
});
get("library-button").addEventListener("click", libraryDialog);
get("save-button").addEventListener("click", saveDialog);
get("export-button").addEventListener("click", exportDialog);
get("close-dialog").addEventListener("click", () => dialog.close());
settingsToggle.addEventListener("click", () => setInspector(false, true));
collapseToggle.addEventListener("click", () => setInspector(true, true));
narrow.addEventListener("change", (event) => setInspector(event.matches));
play.addEventListener("click", togglePause);
osMotion.addEventListener("change", updatePlayback);
immersive.addEventListener("click", () => toggleImmersive());
get("reset-camera").addEventListener("click", () => {
  engine?.camera.reset();
  engine?.invalidate();
});
get("zoom-in").addEventListener("click", () => {
  engine?.camera.zoom(0.16);
  engine?.invalidate();
});
get("zoom-out").addEventListener("click", () => {
  engine?.camera.zoom(-0.16);
  engine?.invalidate();
});
canvas.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    togglePause();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.body.classList.contains("immersive"))
    toggleImmersive(false);
});
fullscreen.addEventListener("click", () => {
  if (document.fullscreenElement)
    void document
      .exitFullscreen()
      .catch(() => announce("Fullscreen could not close."));
  else if (stage.requestFullscreen && document.fullscreenEnabled) {
    void stage.requestFullscreen().catch(() => toggleImmersive(true));
  } else toggleImmersive();
});
document.addEventListener("fullscreenchange", () => {
  const active = document.fullscreenElement === stage;
  fullscreen.setAttribute(
    "aria-label",
    active ? "Exit fullscreen" : "Enter fullscreen",
  );
  fullscreen.innerHTML = icon(active ? "shrink" : "expand");
});
seed.addEventListener("change", () => {
  seed.value = textFrom(seed.value, scene.seed, 64);
  updateScene({ ...scene, seed: seed.value });
});
seed.addEventListener("keydown", (event) => {
  if (event.key === "Enter") seed.blur();
});
get("random-seed").addEventListener("click", () => {
  seed.value = `AST-${crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase()}`;
  updateScene({ ...scene, seed: seed.value });
});
mode.addEventListener("change", () => {
  const value = modes.find((entry) => entry === mode.value);
  if (value) setSetting("mode", value);
});
get("reset-scene").addEventListener("click", () => {
  const actions = element("div", "dialog-buttons");
  actions.append(
    button(
      "Reset scene",
      () => {
        paused = false;
        engine?.setPaused(false);
        choosePreset();
        dialog.close();
        announce("Default scene restored.");
      },
      { css: "button primary" },
    ),
    button("Cancel", () => dialog.close()),
  );
  showDialog(
    "Reset defaults",
    element(
      "p",
      "dialog-text",
      "Restore the default Purple Nebula scene. Saved scenes stay in your library.",
    ),
    actions,
  );
});
importFile.addEventListener("change", () => {
  const file = importFile.files?.[0];
  importFile.value = "";
  if (!file) return;
  if (file.size > MAX_SCENE_BYTES) {
    announce("Scene files must be 64 KB or smaller.");
    return;
  }
  void file
    .text()
    .then((text) => {
      const imported = importScene(text);
      updateScene(imported, true);
      dialog.close();
      announce(`Imported “${scene.name}”.`);
    })
    .catch((error: unknown) =>
      announce(
        error instanceof Error
          ? error.message
          : "The scene could not be imported.",
      ),
    );
});
setInspector(collapsed);
updateScene(scene, true);
