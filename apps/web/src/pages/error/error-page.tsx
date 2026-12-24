import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { Button } from "@mantine/core";
import { LockKeyIcon, MagnifyingGlassIcon, WarningIcon } from "@phosphor-icons/react";

import { getErrorMessage } from "@/shared/api";
import { ROUTES } from "@/shared/config/routes.ts";
import { StatusScreen } from "@/shared/ui/status-screen";

const home = (
  <Button component={Link} to={ROUTES.home}>
    Bosh sahifa
  </Button>
);

/** 403, 404 and unexpected errors of any route. */
export function ErrorPage() {
  const error = useRouteError();
  const status = isRouteErrorResponse(error) ? error.status : null;

  if (status === 403) {
    return (
      <StatusScreen
        icon={<LockKeyIcon size={32} />}
        color="orange"
        title="Ruxsat yo'q"
        description="Bu sahifani ochish uchun ruxsatingiz yo'q. Kerak bo'lsa, administratorga murojaat qiling."
        actions={home}
      />
    );
  }
  if (status === 404) {
    return (
      <StatusScreen
        icon={<MagnifyingGlassIcon size={32} />}
        color="brand"
        title="Sahifa topilmadi"
        description="Manzil noto'g'ri yoki sahifa o'chirilgan."
        actions={home}
      />
    );
  }
  return (
    <StatusScreen
      icon={<WarningIcon size={32} />}
      color="red"
      title="Xatolik yuz berdi"
      description={getErrorMessage(error)}
      details={error instanceof Error ? error.stack : undefined}
      actions={<Button onClick={() => window.location.reload()}>Qayta yuklash</Button>}
    />
  );
}
