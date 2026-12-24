import { Button } from "@mantine/core";
import { ArrowClockwiseIcon, LockKeyIcon, SignOutIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { useLogout } from "@/features/auth";

import { sessionQuery } from "@/entities/session";

import { useDocumentTitle } from "@/shared/lib";
import { StatusScreen } from "@/shared/ui/status-screen";

/** An account without a role has nothing to open: it waits here until an administrator assigns one. */
export function NoRolePage() {
  useDocumentTitle("Ruxsat yo'q");
  const { refetch, isFetching } = useQuery(sessionQuery());
  const { mutate: logout, isPending } = useLogout();

  return (
    <StatusScreen
      icon={<LockKeyIcon size={32} />}
      color="orange"
      title="Ruxsat yo'q"
      description="Hisobingizga hali rol biriktirilmagan. Administrator rol biriktirgach, “Qayta tekshirish” tugmasini bosing."
      actions={
        <>
          <Button leftSection={<ArrowClockwiseIcon />} loading={isFetching} onClick={() => void refetch()}>
            Qayta tekshirish
          </Button>
          <Button color="gray" leftSection={<SignOutIcon />} loading={isPending} onClick={() => logout()}>
            Chiqish
          </Button>
        </>
      }
    />
  );
}
