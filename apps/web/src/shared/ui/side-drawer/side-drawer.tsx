import { type FormEvent, type ReactNode, Suspense, useMemo, useRef, useState } from "react";
import { Center, Drawer, Group, Loader, type MantineSize, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";

import classes from "./side-drawer.module.scss";
import { DrawerDialogContext, UnsavedChangesContext, useUnsavedChanges } from "./unsaved-changes.ts";

interface SideDrawerProps {
  opened: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  size?: MantineSize | number | string;
}

/**
 * Right-hand drawer for actions on the current page (create, edit, assign) instead of a separate page.
 * Content may be `React.lazy`: the form's code loads only when the drawer opens. Default width "lg" (620px) fits
 * two inputs side by side; forms with cards or grids pass "xl". On phones it takes the full width.
 */
export function SideDrawer({ opened, onClose, title, children, size = "lg" }: SideDrawerProps) {
  const dirtyParts = useRef(new Set<string>());
  const [dialogOpen, setDialogOpen] = useState(false);
  // One question at a time: Esc pressed twice must not stack two of them
  const asking = useRef(false);
  const registry = useMemo(
    () => ({
      set: (id: string, dirty: boolean) => {
        if (dirty) dirtyParts.current.add(id);
        else dirtyParts.current.delete(id);
      }
    }),
    []
  );

  // Outside click, Esc and ✕ come here; the form's own "Bekor qilish" closes on purpose and does not ask
  const requestClose = () => {
    if (dirtyParts.current.size === 0) {
      onClose();
      return;
    }
    if (asking.current) return;
    asking.current = true;
    modals.openConfirmModal({
      title: "Saqlanmagan o'zgarishlar",
      children: <Text size="sm">Kiritgan ma'lumotlaringiz hali saqlanmagan. Yopsangiz, ular yo'qoladi.</Text>,
      labels: { confirm: "Yopish", cancel: "Davom etish" },
      confirmProps: { color: "red" },
      cancelProps: { color: "gray" },
      // Above the drawer it guards
      zIndex: 1000,
      onConfirm: onClose,
      onClose: () => {
        asking.current = false;
      }
    });
  };

  return (
    <Drawer
      opened={opened}
      onClose={requestClose}
      closeOnEscape={!dialogOpen}
      title={title}
      position="right"
      size={size}
      padding="lg"
    >
      <DrawerDialogContext.Provider value={setDialogOpen}>
        <UnsavedChangesContext.Provider value={registry}>
          <Suspense
            fallback={
              <Center h={200}>
                <Loader />
              </Center>
            }
          >
            {children}
          </Suspense>
        </UnsavedChangesContext.Provider>
      </DrawerDialogContext.Provider>
    </Drawer>
  );
}

/**
 * Form layout inside a drawer: fields scroll, actions stay at the bottom. `dirty` (a Mantine form's
 * `form.isDirty()`) makes the drawer ask before an outside click, Esc or ✕ throws the input away.
 */
export function SideDrawerForm({
  children,
  actions,
  onSubmit,
  dirty = false
}: {
  children: ReactNode;
  actions: ReactNode;
  /** Mantine `form.onSubmit(handler)` fits as is */
  onSubmit: (event?: FormEvent<HTMLFormElement>) => void;
  /** Changes not saved yet */
  dirty?: boolean;
}) {
  useUnsavedChanges(dirty);
  return (
    <form onSubmit={onSubmit} noValidate>
      <Stack gap="md">{children}</Stack>
      <Group justify="flex-end" gap="sm" className={classes.actions}>
        {actions}
      </Group>
    </form>
  );
}
