import { createContext, useContext, useEffect, useId } from "react";

import { holdReload } from "@/shared/lib";

/** What a drawer keeps of its content: which parts (forms) hold changes not saved yet. */
interface UnsavedChangesRegistry {
  set: (id: string, dirty: boolean) => void;
}

const UnsavedChangesContext = createContext<UnsavedChangesRegistry | null>(null);

/** Tells the drawer whether a dialog of its content is open over it. */
const DrawerDialogContext = createContext<((open: boolean) => void) | null>(null);

/**
 * Declares a dialog over the drawer: meanwhile Esc is the dialog's alone and does not close the drawer under it too.
 */
function useDialogOverDrawer(open: boolean) {
  const report = useContext(DrawerDialogContext);
  useEffect(() => {
    if (!open) return;
    report?.(true);
    return () => report?.(false);
  }, [report, open]);
}

/**
 * Declares unsaved changes: the drawer around asks before it closes (outside click, Esc, ✕), and the browser asks
 * before the tab reloads or closes. Pass `form.isDirty()` of a Mantine form, or any "the user changed something".
 */
function useUnsavedChanges(dirty: boolean) {
  const registry = useContext(UnsavedChangesContext);
  const id = useId();

  useEffect(() => {
    registry?.set(id, dirty);
    return () => registry?.set(id, false);
  }, [registry, id, dirty]);

  useEffect(() => {
    if (!dirty) return;
    return holdReload();
  }, [dirty]);
}

export { DrawerDialogContext, UnsavedChangesContext, useDialogOverDrawer, useUnsavedChanges };
