const drawing: Record<string, string> = {
  folder:
    '<path d="M3 19V6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3Z"/><path d="M3 9h18"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  sliders:
    '<path d="M4 6h5m4 0h7M4 12h9m4 0h3M4 18h2m4 0h10"/><circle cx="11" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  hidden:
    '<path d="m4 4 16 16M9.5 6.4c.8-.3 1.6-.4 2.5-.4 6 0 9.5 6 9.5 6s-1 1.7-2.8 3.2M6.1 8.1C3.8 9.8 2.5 12 2.5 12s3.5 6 9.5 6c1.9 0 3.5-.6 4.9-1.4"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  shrink: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  pause: '<path d="M10 6H7v12h3zm7 0h-3v12h3z"/>',
  play: '<path d="m8 5 11 7-11 7z"/>',
  target:
    '<circle cx="12" cy="12" r="6"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3"/><circle cx="12" cy="12" r="1.2"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  mouse: '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v3"/>',
  panel:
    '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M15 5v14m-6-9 2 2-2 2"/>',
  spark:
    '<path d="M12 2.7c.9 5.8 3.5 8.4 9.3 9.3-5.8.9-8.4 3.5-9.3 9.3-.9-5.8-3.5-8.4-9.3-9.3 5.8-.9 8.4-3.5 9.3-9.3Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  shuffle:
    '<path d="M3 7h3c4 0 5 10 10 10h4m-3-3 3 3-3 3M3 17h3c1.4 0 2.4-1.2 3.3-2.8M13 9.6c.9-1.5 1.7-2.6 3-2.6h4m-3-3 3 3-3 3"/>',
  save: '<path d="M4 4h13l3 3v13H4zM8 4v6h7V4M8 20v-6h8v6"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  rotate: '<path d="M4 10a8 8 0 1 1 1.5 7M4 10V5m0 5h5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  up: '<path d="M12 20V4m-5 5 5-5 5 5"/>',
  down: '<path d="M12 4v16m5-5-5 5-5-5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trash: '<path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14m-7 4v6m3-6v6"/>',
  upload: '<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
};

export function icon(name: string) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${drawing[name] ?? ""}</svg>`;
}

export function get<T extends HTMLElement = HTMLElement>(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element ${id}`);
  return element as T;
}

export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  css = "",
  text = "",
) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (text) node.textContent = text;
  return node;
}

export function button(
  text: string,
  action: () => void,
  options: { icon?: string; css?: string; iconOnly?: boolean } = {},
) {
  const node = element("button", options.css ?? "button outline");
  node.type = "button";
  if (options.icon) node.innerHTML = icon(options.icon);
  if (options.iconOnly) {
    node.setAttribute("aria-label", text);
    node.title = text;
  } else node.append(document.createTextNode(text));
  node.addEventListener("click", action);
  return node;
}

export function details(title: string, open = false) {
  const group = element("details", "advanced");
  group.open = open;
  group.append(element("summary", "", title));
  return group;
}

export function labelField(label: string, input: HTMLElement, id: string) {
  const field = element("div", "field");
  const caption = element("label", "", label);
  caption.htmlFor = id;
  input.id = id;
  field.append(caption, input);
  return field;
}

export function slider(
  label: string,
  id: string,
  bounds: readonly [number, number],
  value: number,
  onInput: (value: number) => void,
) {
  const field = element("div", "range-field");
  const row = element("div", "range-meta");
  const caption = element("label", "", label);
  const output = element("output");
  const input = element("input");
  caption.htmlFor = input.id = id;
  output.setAttribute("aria-hidden", "true");
  input.type = "range";
  input.min = String(bounds[0]);
  input.max = String(bounds[1]);
  input.step = String(id === "layer-count-input" ? 1 : 0.01);
  function sync(number: number) {
    input.value = String(number);
    output.value =
      id === "layer-count-input"
        ? String(number)
        : `${Math.round(number * 100)}%`;
    input.setAttribute("aria-valuetext", output.value);
    input.style.setProperty(
      "--progress",
      `${((number - bounds[0]) / (bounds[1] - bounds[0])) * 100}%`,
    );
  }
  sync(value);
  input.addEventListener("input", () => {
    sync(input.valueAsNumber);
    onInput(input.valueAsNumber);
  });
  row.append(caption, output);
  field.append(row, input);
  return { field, sync };
}

export function colorPicker(
  label: string,
  id: string,
  color: string,
  change: (color: string) => void,
) {
  const input = element("input");
  input.type = "color";
  input.value = color;
  input.addEventListener("input", () => change(input.value));
  return labelField(label, input, id);
}

export function checkbox(
  label: string,
  checked: boolean,
  change: (checked: boolean) => void,
) {
  const field = element("label", "checkbox");
  const input = element("input");
  input.type = "checkbox";
  input.checked = checked;
  input.addEventListener("change", () => change(input.checked));
  field.append(input, document.createTextNode(label));
  return field;
}

export function select<K extends string>(
  entries: ReadonlyArray<readonly [K, string]>,
  value: K,
  change: (key: K) => void,
) {
  const input = element("select");
  for (const [key, label] of entries) input.add(new Option(label, key));
  input.value = value;
  input.addEventListener("change", () => {
    const entry = entries.find(([key]) => key === input.value);
    if (entry) change(entry[0]);
  });
  return input;
}
