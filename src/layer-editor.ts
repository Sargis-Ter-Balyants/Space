import {
  layerRanges,
  layerTypes,
  makeId,
  MAX_LAYERS,
  moveLayer,
  newLayer,
  validateLayer,
  type Layer,
  type LayerType,
} from "./config";
import {
  button,
  checkbox,
  colorPicker,
  details,
  element,
  labelField,
  select,
  slider,
} from "./ui";

const typeLabel: Record<LayerType, string> = {
  stars: "Stars",
  dust: "Cosmic dust",
  nebula: "Nebula",
  planet: "Planet",
  meteors: "Shooting stars",
};

export class LayerEditor {
  private currentId?: string;
  private layers: Layer[] = [];
  private expanded = new Set(["Appearance"]);

  constructor(
    private readonly root: HTMLElement,
    private readonly onChange: (layers: Layer[]) => void,
  ) {}

  mount(layers: Layer[], reset = false) {
    this.layers = layers;
    if (reset || !layers.some((layer) => layer.id === this.currentId))
      this.currentId =
        layers.find((layer) => layer.type === "stars")?.id ?? layers[0]?.id;
    this.render();
  }

  private update(layers: Layer[], rebuild = false, focus?: string) {
    this.layers = layers;
    this.onChange(layers);
    if (rebuild) {
      this.render();
      if (focus) {
        const next = this.root.querySelector<HTMLButtonElement>(
          `[data-focus="${focus}"]`,
        );
        if (!next?.disabled) next?.focus({ preventScroll: true });
        else
          this.root
            .querySelector<HTMLButtonElement>(".layer-row.selected .layer-name")
            ?.focus({ preventScroll: true });
      }
    }
  }

  private edit(layer: Layer, delta: Partial<Layer>, rebuild = false) {
    const rows = this.layers.map((entry) =>
      entry.id === layer.id
        ? validateLayer({ ...entry, ...delta }, entry.id)
        : entry,
    );
    this.update(rows, rebuild);
  }

  private add(front: boolean) {
    if (this.layers.length >= MAX_LAYERS) return;
    const layer = newLayer(makeId());
    this.currentId = layer.id;
    this.update(
      front ? [...this.layers, layer] : [layer, ...this.layers],
      true,
      layer.id,
    );
  }

  private render() {
    const fragment = document.createDocumentFragment();
    const selected = this.layers.find((layer) => layer.id === this.currentId);
    if (!this.layers.length)
      fragment.append(
        element(
          "p",
          "empty-layers",
          "Add a layer to start building this scene.",
        ),
      );
    const rows = element("div");
    // Display front to back while preserving the renderer's back-to-front order.
    for (let index = this.layers.length - 1; index >= 0; index--) {
      const layer = this.layers[index];
      const row = element(
        "div",
        `layer-row${layer.id === this.currentId ? " selected" : ""}`,
      );
      const name = button(
        "",
        () => {
          this.currentId = layer.id;
          this.render();
          this.root
            .querySelector<HTMLButtonElement>(`[data-focus="${layer.id}"]`)
            ?.focus({ preventScroll: true });
        },
        { css: "layer-name" },
      );
      name.dataset.focus = layer.id;
      name.setAttribute("aria-pressed", String(layer.id === this.currentId));
      const dot = element("span", "layer-dot");
      dot.style.setProperty("--layer-color", layer.color);
      name.append(dot, element("span", "", layer.name));
      const visibility = button(
        `${layer.visible ? "Hide" : "Show"} ${layer.name}`,
        () => {
          this.edit(layer, { visible: !layer.visible }, true);
          this.root
            .querySelector<HTMLButtonElement>(
              `[data-focus="${layer.id}-visible"]`,
            )
            ?.focus({ preventScroll: true });
        },
        {
          icon: layer.visible ? "eye" : "hidden",
          css: "icon-button",
          iconOnly: true,
        },
      );
      visibility.dataset.focus = `${layer.id}-visible`;
      const rowActions = ([-1, 1] as const).map((direction) => {
        const id = `${layer.id}-${direction === 1 ? "front" : "back"}`;
        const arrow = button(
          `Move ${layer.name} ${direction === 1 ? "forward" : "backward"}`,
          () => {
            this.update(moveLayer(this.layers, layer.id, direction), true, id);
          },
          {
            icon: direction === 1 ? "up" : "down",
            css: "icon-button",
            iconOnly: true,
          },
        );
        arrow.dataset.focus = id;
        arrow.disabled =
          index + direction < 0 || index + direction >= this.layers.length;
        return arrow;
      });
      row.append(name, visibility, rowActions[1], rowActions[0]);
      rows.append(row);
    }
    fragment.append(rows);
    const actions = element("div", "layer-actions");
    const front = button("Add front", () => this.add(true), { icon: "plus" });
    const back = button("Add back", () => this.add(false), { icon: "plus" });
    front.dataset.focus = "add-front";
    front.disabled = back.disabled = this.layers.length >= MAX_LAYERS;
    actions.append(front, back);
    fragment.append(actions);
    if (selected) fragment.append(this.properties(selected));
    this.root.replaceChildren(fragment);
  }

  private group(title: string) {
    const group = details(title, this.expanded.has(title));
    group.addEventListener("toggle", () => {
      if (group.open) this.expanded.add(title);
      else this.expanded.delete(title);
    });
    return group;
  }

  private properties(layer: Layer) {
    const panel = element("div", "layer-properties");
    const name = element("input");
    name.type = "text";
    name.value = layer.name;
    name.maxLength = 48;
    name.addEventListener("change", () => {
      this.edit(layer, { name: name.value }, true);
      this.root
        .querySelector<HTMLInputElement>("#layer-name")
        ?.focus({ preventScroll: true });
    });
    const type = select(
      layerTypes.map((entry) => [entry, typeLabel[entry]] as const),
      layer.type,
      (next) => {
        this.edit(layer, { type: next }, true);
        this.root
          .querySelector<HTMLSelectElement>("#layer-type")
          ?.focus({ preventScroll: true });
      },
    );
    const identity = element("div", "options-grid");
    identity.append(
      labelField("Layer name", name, "layer-name"),
      labelField("Layer type", type, "layer-type"),
    );
    const appearance = this.group("Appearance");
    appearance.append(
      slider(
        "Opacity",
        "layer-opacity",
        layerRanges.opacity,
        layer.opacity,
        (value) => this.edit(layer, { opacity: value }),
      ).field,
    );
    const colors = element("div", "options-grid");
    const natural =
      layer.type === "stars"
        ? checkbox("Natural star colors", layer.naturalColors, (value) =>
            this.edit(layer, { naturalColors: value }),
          )
        : undefined;
    colors.append(
      colorPicker("Layer color", "layer-color", layer.color, (value) => {
        this.edit(layer, { color: value, naturalColors: false });
        const toggle = natural?.querySelector("input");
        if (toggle) toggle.checked = false;
        this.root
          .querySelector<HTMLElement>(".layer-row.selected .layer-dot")
          ?.style.setProperty("--layer-color", value);
      }),
    );
    if (layer.type !== "meteors")
      colors.append(
        colorPicker(
          "Glow color",
          "layer-glow-color",
          layer.glowColor,
          (value) => this.edit(layer, { glowColor: value }),
        ),
      );
    appearance.append(colors);
    if (natural) appearance.append(natural);
    const particles = layer.type === "stars" || layer.type === "dust";
    const motion = this.group(particles ? "Particles and motion" : "Motion");
    if (particles) {
      appearance.append(
        slider(
          "Layer glow",
          "layer-glow",
          layerRanges.glow,
          layer.glow,
          (value) => this.edit(layer, { glow: value }),
        ).field,
        slider("Blur", "layer-blur", layerRanges.blur, layer.blur, (value) =>
          this.edit(layer, { blur: value }),
        ).field,
      );
      motion.append(
        slider(
          "Particle count",
          "layer-count-input",
          layerRanges.count,
          layer.count,
          (value) => this.edit(layer, { count: value }),
        ).field,
      );
      const sizes = element("div", "options-grid");
      for (const [key, label] of [
        ["minRadius", "Min radius"],
        ["maxRadius", "Max radius"],
      ] as const) {
        const input = element("input");
        input.type = "number";
        input.step = "0.01";
        input.min = String(layerRanges.radius[0]);
        input.max = String(layerRanges.radius[1]);
        input.value = String(layer[key]);
        input.addEventListener("input", () => {
          if (Number.isFinite(input.valueAsNumber))
            this.edit(layer, { [key]: input.valueAsNumber });
        });
        input.addEventListener("change", () => {
          const latest = this.layers.find((entry) => entry.id === layer.id);
          const min =
            this.root.querySelector<HTMLInputElement>("#layer-minRadius");
          const max =
            this.root.querySelector<HTMLInputElement>("#layer-maxRadius");
          if (latest && min && max) {
            min.value = String(latest.minRadius);
            max.value = String(latest.maxRadius);
          }
        });
        sizes.append(labelField(label, input, `layer-${key}`));
      }
      motion.append(sizes);
    }
    motion.append(
      slider(
        "Movement speed",
        "layer-speed",
        layerRanges.speed,
        layer.speed,
        (value) => this.edit(layer, { speed: value }),
      ).field,
    );
    const actions = element("div", "layer-actions");
    const duplicate = button(
      "Duplicate",
      () => {
        if (this.layers.length >= MAX_LAYERS) return;
        const index = this.layers.findIndex((entry) => entry.id === layer.id);
        const copy = validateLayer(
          {
            ...this.layers[index],
            name: `${this.layers[index].name.slice(0, 41)} copy`,
          },
          makeId(),
        );
        const next = [...this.layers];
        next.splice(index + 1, 0, copy);
        this.currentId = copy.id;
        this.update(next, true, copy.id);
      },
      { icon: "copy" },
    );
    duplicate.disabled = this.layers.length >= MAX_LAYERS;
    actions.append(
      duplicate,
      button(
        "Reset",
        () => {
          this.update(
            this.layers.map((entry) =>
              entry.id === layer.id ? newLayer(entry.id, entry.type) : entry,
            ),
            true,
            layer.id,
          );
        },
        { icon: "rotate" },
      ),
      button(
        "Remove",
        () => {
          const index = this.layers.findIndex((entry) => entry.id === layer.id);
          const next = this.layers.filter((entry) => entry.id !== layer.id);
          this.currentId = next[Math.min(index, next.length - 1)]?.id;
          this.update(next, true, this.currentId ?? "add-front");
        },
        { icon: "trash" },
      ),
    );
    panel.append(identity, appearance, motion, actions);
    return panel;
  }
}
