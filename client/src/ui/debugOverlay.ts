const REFRESH_MS = 1000;

/** F3 panel, until `signal` says the game is over. `read` supplies the rows; frames per second are counted here. */
export function createDebugOverlay(panel: HTMLElement, read: () => Readonly<Record<string, string>>, signal: AbortSignal) {
  let frames = 0;
  let last = performance.now();

  window.addEventListener("keydown", (event) => {
    if (event.code !== "F3") return;
    event.preventDefault();
    panel.hidden = !panel.hidden;
  }, { signal });

  const refresh = setInterval(() => {
    const now = performance.now();
    const fps = (frames * 1000) / (now - last);
    frames = 0;
    last = now;
    if (panel.hidden) return;
    const rows = Object.entries({ fps: fps.toFixed(0), ...read() });
    panel.replaceChildren(
      ...rows.map(([name, value]) => {
        const row = document.createElement("div");
        row.dataset["row"] = name;
        row.textContent = `${name} ${value}`;
        return row;
      }),
    );
  }, REFRESH_MS);
  signal.addEventListener("abort", () => {
    clearInterval(refresh);
  });

  return { countFrame: () => (frames += 1) };
}
