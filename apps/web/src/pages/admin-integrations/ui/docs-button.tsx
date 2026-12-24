import { Link } from "react-router";
import { Button } from "@mantine/core";
import { BookOpenTextIcon } from "@phosphor-icons/react";

import { ROUTES } from "@/shared/config/routes.ts";

/** Opens beside the page: the address is for sending to developers. */
export function DocsButton() {
  return (
    <Button variant="default" leftSection={<BookOpenTextIcon />} component={Link} to={ROUTES.apiDocs} target="_blank">
      API hujjati
    </Button>
  );
}
