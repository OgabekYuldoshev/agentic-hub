import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { trpc } from "@/shared/api";

/** Agents show their tools, so they are refreshed as well. */
function useRefresh() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.tools.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.agents.pathKey() })
    ]);
}

function useSaved(message: string) {
  const refresh = useRefresh();
  return {
    onSuccess: async () => {
      await refresh();
      toast.success(message);
    }
  };
}

const inForm = { meta: { silentError: true } };

export const useCreateToolServer = () =>
  useMutation(trpc.tools.servers.create.mutationOptions({ ...inForm, ...useSaved("Tizim qo'shildi") }));

export const useUpdateToolServer = () =>
  useMutation(trpc.tools.servers.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useDeleteToolServer = () =>
  useMutation(trpc.tools.servers.remove.mutationOptions(useSaved("Tizim o'chirildi")));

/** Reads the tools of an MCP server anew. */
export function useSyncToolServer() {
  const refresh = useRefresh();
  return useMutation(
    trpc.tools.servers.sync.mutationOptions({
      onSuccess: async ({ total, added, removed, closed }) => {
        await refresh();
        const changes = [added > 0 && `${added} ta yangi`, removed > 0 && `${removed} tasi serverda endi yo'q`];
        toast.success(`${total} ta tool`, { description: changes.filter(Boolean).join(", ") || "O'zgarish yo'q" });
        if (closed.length > 0)
          toast.warning("Server bu toollar ma'lumotni o'zgartirishini bildirdi, agentlar ularni endi ishlatmaydi", {
            description: closed.join(", ")
          });
      }
    })
  );
}

export const useCreateTool = () =>
  useMutation(trpc.tools.create.mutationOptions({ ...inForm, ...useSaved("Tool qo'shildi") }));

export const useUpdateTool = () =>
  useMutation(trpc.tools.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useSetToolAccess = () =>
  useMutation(trpc.tools.setAccess.mutationOptions(useSaved("O'zgarishlar saqlandi")));

export const useSetToolPersonal = () =>
  useMutation(trpc.tools.setPersonal.mutationOptions(useSaved("O'zgarishlar saqlandi")));

export const useDeleteTool = () => useMutation(trpc.tools.remove.mutationOptions(useSaved("Tool o'chirildi")));

export const useRunTool = () => useMutation(trpc.tools.run.mutationOptions(inForm));
