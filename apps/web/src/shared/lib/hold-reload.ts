let holds = 0;

const warn = (event: BeforeUnloadEvent) => event.preventDefault();

/** The browser asks before the tab reloads or closes, until the returned function is called. */
export function holdReload(): () => void {
  holds += 1;
  if (holds === 1) window.addEventListener("beforeunload", warn);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holds -= 1;
    if (holds === 0) window.removeEventListener("beforeunload", warn);
  };
}
