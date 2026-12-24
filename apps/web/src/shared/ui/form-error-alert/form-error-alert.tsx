import { Alert } from "@mantine/core";
import { WarningCircleIcon } from "@phosphor-icons/react";

import { getErrorMessage } from "@/shared/api";

/** A failed form submission's message (field errors go to the fields themselves). */
export function FormErrorAlert({ error }: { error: unknown }) {
  if (!error) return null;

  return (
    <Alert color="red" variant="filled" icon={<WarningCircleIcon />}>
      {getErrorMessage(error)}
    </Alert>
  );
}
