import { useState } from "react";

/** Rows are short until clicked, so that more of them fit on the screen. */
export function useOpenedRows<K extends string | number>() {
  const [opened, setOpened] = useState<ReadonlySet<K>>(new Set());
  const toggle = (key: K) =>
    setOpened((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  return { isOpened: (key: K) => opened.has(key), toggle };
}
