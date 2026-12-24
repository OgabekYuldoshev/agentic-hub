import { useEffect, useRef } from "react";

/**
 * For a strip of tabs or menu items that scrolls sideways on phones: brings the active one (`data-active`) to the
 * middle, so a page opened by a link shows where it is. Does nothing while everything fits.
 */
export function useActiveInView<T extends HTMLElement>(active: string) {
  const ref = useRef<T>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `active` is what moves the `data-active` mark
  useEffect(() => {
    const strip = ref.current;
    const item = strip?.querySelector("[data-active]");
    if (!strip || !item || strip.scrollWidth <= strip.clientWidth) return;
    const stripBox = strip.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    strip.scrollBy({ left: itemBox.left - stripBox.left - (stripBox.width - itemBox.width) / 2 });
  }, [active]);

  return ref;
}
