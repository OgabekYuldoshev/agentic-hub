import type { Permission } from "@agentic-hub/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Role } from "@/entities/role";
import { sessionQuery } from "@/entities/session";

import { trpc } from "@/shared/api";

/** Roles changed: users show their names, and the current user may hold one of them. */
function useRefreshRoles() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.roles.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.users.pathKey() }),
      queryClient.invalidateQueries({ queryKey: sessionQuery().queryKey })
    ]);
}

export function useCreateRole() {
  const refresh = useRefreshRoles();
  return useMutation(
    trpc.roles.create.mutationOptions({
      meta: { silentError: true },
      onSuccess: async () => {
        await refresh();
        toast.success("Rol qo'shildi");
      }
    })
  );
}

interface RoleEdit {
  id: string;
  /** Omitted when unchanged */
  details?: { name: string; description: string };
  /** Omitted when unchanged */
  permissions?: Permission[];
}

/** One "Saqlash" for the details and the permissions: only what changed is sent. */
export function useEditRole() {
  const refresh = useRefreshRoles();
  const { mutateAsync: update } = useMutation(trpc.roles.update.mutationOptions({ meta: { silentError: true } }));
  const { mutateAsync: setPermissions } = useMutation(
    trpc.roles.setPermissions.mutationOptions({ meta: { silentError: true } })
  );
  return useMutation({
    meta: { silentError: true },
    mutationFn: async ({ id, details, permissions }: RoleEdit) => {
      if (details) await update({ id, ...details });
      if (permissions) await setPermissions({ id, permissions });
    },
    onSuccess: () => toast.success("O'zgarishlar saqlandi"),
    // After a failure too: the first of the two may have been saved
    onSettled: refresh
  });
}

export function useDeleteRole(role: Role) {
  const refresh = useRefreshRoles();
  return useMutation(
    trpc.roles.remove.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success(`"${role.name}" roli o'chirildi`);
      }
    })
  );
}
