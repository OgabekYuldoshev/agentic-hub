import type { CSSProperties } from "react";
import { CheckIcon, InfoIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import { Toaster as Sonner } from "sonner";

import classes from "./toaster.module.scss";

const ICON_SIZE = 12;

/**
 * The app's toasts: Sonner's stacking and swiping, drawn like Mantine's `Notification` (Sonner's own look is off,
 * `unstyled`): the surface of a card, a round colored mark for the kind, title and dimmed text, the close button on
 * the right. Top centre, in the header's empty middle; three at a time, the rest stacked behind, spread on hover.
 */
export function Toaster() {
  return (
    <Sonner
      // Always "light": the colors are Mantine's own (light-dark in the stylesheet), and Sonner's "dark" paints the
      // close button black past `unstyled`
      theme="light"
      position="top-center"
      offset={{ top: 12 }}
      mobileOffset={{ top: 12 }}
      visibleToasts={3}
      duration={4000}
      gap={10}
      closeButton
      style={{ "--width": "420px" } as CSSProperties}
      icons={{
        success: <CheckIcon size={ICON_SIZE} weight="bold" />,
        error: <XIcon size={ICON_SIZE} weight="bold" />,
        warning: <WarningIcon size={ICON_SIZE} weight="bold" />,
        info: <InfoIcon size={ICON_SIZE} weight="bold" />
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: classes.toast,
          icon: classes.icon,
          content: classes.content,
          title: classes.title,
          description: classes.description,
          actionButton: classes.action,
          closeButton: classes.close
        }
      }}
    />
  );
}
