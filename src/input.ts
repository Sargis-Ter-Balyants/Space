import type { Engine } from "./engine";

export function bindCamera(canvas: HTMLCanvasElement, engine: Engine) {
  const signal = new AbortController();
  const options = { signal: signal.signal };
  const pointers = new Map<number, { x: number; y: number }>();
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || pointers.size >= 2) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.classList.add("dragging");
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      const { width, height, left, top } = canvas.getBoundingClientRect();
      const x = event.clientX;
      const y = event.clientY;
      const previous = pointers.get(event.pointerId);
      if (previous && pointers.size === 2) {
        const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
        if (other) {
          const before = Math.hypot(other.x - previous.x, other.y - previous.y);
          const after = Math.hypot(other.x - x, other.y - y);
          if (before > 5 && after > 5)
            engine.camera.zoom(Math.log(after / before));
        }
      } else if (previous) {
        engine.camera.pan(
          ((x - previous.x) * 5) / width,
          ((y - previous.y) * 5) / height,
        );
      } else if (event.pointerType !== "touch") {
        engine.camera.pointer.x = ((x - left) / width) * 2 - 1;
        engine.camera.pointer.y = ((y - top) / height) * 2 - 1;
      }
      if (previous) {
        pointers.set(event.pointerId, { x, y });
        engine.invalidate();
      }
    },
    options,
  );

  for (const name of [
    "lostpointercapture",
    "pointercancel",
    "pointerup",
  ] as const) {
    canvas.addEventListener(
      name,
      (event) => {
        pointers.delete(event.pointerId);
        if (!pointers.size) canvas.classList.remove("dragging");
      },
      options,
    );
  }
  canvas.addEventListener(
    "pointerleave",
    () => {
      engine.camera.pointer.x = 0;
      engine.camera.pointer.y = 0;
    },
    options,
  );
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      engine.camera.zoom(
        -Math.sign(event.deltaY) *
          Math.min(Math.abs(event.deltaY) * 0.0013, 0.16),
      );
      engine.invalidate();
    },
    { ...options, passive: false },
  );
  canvas.addEventListener(
    "keydown",
    (event) => {
      switch (event.key) {
        case "ArrowLeft":
          engine.camera.pan(-0.16, 0);
          break;
        case "ArrowRight":
          engine.camera.pan(0.16, 0);
          break;
        case "ArrowUp":
          engine.camera.pan(0, -0.16);
          break;
        case "ArrowDown":
          engine.camera.pan(0, 0.16);
          break;
        case "+":
        case "=":
          engine.camera.zoom(0.12);
          break;
        case "-":
          engine.camera.zoom(-0.12);
          break;
        case "0":
          engine.camera.reset();
          break;
        default:
          return;
      }
      event.preventDefault();
      engine.invalidate();
    },
    options,
  );
  window.addEventListener(
    "pagehide",
    (event) => {
      if (!event.persisted) signal.abort();
    },
    options,
  );
}
