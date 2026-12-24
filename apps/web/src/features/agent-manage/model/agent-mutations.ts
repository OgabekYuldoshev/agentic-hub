import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { trpc } from "@/shared/api";

function useSaved(message: string) {
  const queryClient = useQueryClient();
  return {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.agents.pathKey() });
      toast.success(message);
    }
  };
}

const inForm = { meta: { silentError: true } };

export const useCreateAgent = () =>
  useMutation(trpc.agents.create.mutationOptions({ ...inForm, ...useSaved("Agent yaratildi") }));

export const useUpdateAgent = () =>
  useMutation(trpc.agents.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useConfigureAgent = () =>
  useMutation(trpc.agents.configure.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

/** Only lists are refreshed: the page of the deleted agent may still be open. */
export function useDeleteAgent() {
  const queryClient = useQueryClient();
  return useMutation(
    trpc.agents.remove.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: trpc.agents.list.pathKey() });
        toast.success("Agent o'chirildi");
      }
    })
  );
}
