import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { sessionQuery } from "@/entities/session";
import type { User } from "@/entities/user";

import { trpc } from "@/shared/api";

/** Users changed: their lists, the holder counts of roles, and the current user, who may be the one edited. */
function useRefreshUsers() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.users.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.roles.pathKey() }),
      queryClient.invalidateQueries({ queryKey: sessionQuery().queryKey })
    ]);
}

/** Form mutations show their errors in the form. */
export function useCreateUser() {
  const refresh = useRefreshUsers();
  return useMutation(
    trpc.users.create.mutationOptions({
      meta: { silentError: true },
      onSuccess: async (user) => {
        await refresh();
        toast.success(`${user.fullName} qo'shildi`);
      }
    })
  );
}

interface UserEdit {
  id: string;
  /** Omitted when unchanged */
  profile?: { fullName: string; email: string | null };
  /** Omitted when unchanged */
  roleIds?: string[];
}

/** One "Saqlash" for the profile and the roles: only what changed is sent. */
export function useEditUser() {
  const refresh = useRefreshUsers();
  const { mutateAsync: update } = useMutation(trpc.users.update.mutationOptions({ meta: { silentError: true } }));
  const { mutateAsync: setRoles } = useMutation(trpc.users.setRoles.mutationOptions({ meta: { silentError: true } }));
  return useMutation({
    meta: { silentError: true },
    mutationFn: async ({ id, profile, roleIds }: UserEdit) => {
      if (profile) await update({ id, ...profile });
      if (roleIds) await setRoles({ id, roleIds });
    },
    onSuccess: () => toast.success("O'zgarishlar saqlandi"),
    // After a failure too: the first of the two may have been saved
    onSettled: refresh
  });
}

export function useResetUserPassword() {
  return useMutation(
    trpc.users.resetPassword.mutationOptions({
      meta: { silentError: true },
      onSuccess: () => {
        toast.success("Parol yangilandi, foydalanuvchining sessiyalari yopildi");
      }
    })
  );
}

export function useSetUserBlocked(user: User) {
  const refresh = useRefreshUsers();
  return useMutation(
    trpc.users.setBlocked.mutationOptions({
      onSuccess: async (_, { blocked }) => {
        await refresh();
        toast.success(`${user.fullName} ${blocked ? "bloklandi" : "blokdan chiqarildi"}`);
      }
    })
  );
}

export function useDeleteUser(user: User) {
  const refresh = useRefreshUsers();
  return useMutation(
    trpc.users.remove.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success(`${user.fullName} o'chirildi`);
      }
    })
  );
}
