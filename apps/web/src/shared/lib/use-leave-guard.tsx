import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";

import { holdReload } from "./hold-reload.ts";

/**
 * For a form that is a page of its own (drawers ask by themselves): with unsaved changes, asks before another page
 * opens or the tab closes. Call the returned function right before leaving on purpose, e.g. after saving.
 */
export function useLeaveGuard(dirty: boolean): () => void {
  const allowed = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !allowed.current && currentLocation.pathname !== nextLocation.pathname
  );

  useEffect(() => (dirty ? holdReload() : undefined), [dirty]);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    modals.openConfirmModal({
      title: "Saqlanmagan o'zgarishlar",
      children: <Text size="sm">Kiritgan ma'lumotlaringiz hali saqlanmagan. Chiqsangiz, ular yo'qoladi.</Text>,
      labels: { confirm: "Chiqish", cancel: "Davom etish" },
      confirmProps: { color: "red" },
      cancelProps: { color: "gray" },
      closeOnConfirm: true,
      onConfirm: () => blocker.proceed(),
      // Runs after a confirmation as well, when there is nothing left to reset
      onCancel: () => blocker.reset()
    });
  }, [blocker]);

  return () => {
    allowed.current = true;
  };
}
