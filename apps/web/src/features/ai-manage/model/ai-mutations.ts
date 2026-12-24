import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { trpc } from "@/shared/api";

/** Models show their provider and providers count their models, so both are refreshed. */
function useSaved(message: string) {
  const queryClient = useQueryClient();
  return {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.ai.pathKey() });
      toast.success(message);
    }
  };
}

const inForm = { meta: { silentError: true } };

export const useCreateAiProvider = () =>
  useMutation(trpc.ai.providers.create.mutationOptions({ ...inForm, ...useSaved("Ulanish qo'shildi") }));

export const useUpdateAiProvider = () =>
  useMutation(trpc.ai.providers.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useDeleteAiProvider = () =>
  useMutation(trpc.ai.providers.remove.mutationOptions(useSaved("Ulanish o'chirildi")));

export const useCreateAiModel = () =>
  useMutation(trpc.ai.models.create.mutationOptions({ ...inForm, ...useSaved("Model qo'shildi") }));

export const useUpdateAiModel = () =>
  useMutation(trpc.ai.models.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useDeleteAiModel = () => useMutation(trpc.ai.models.remove.mutationOptions(useSaved("Model o'chirildi")));

/** Connects to the provider now, whatever is cached. */
export function useCheckAiProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      queryClient.fetchQuery({ ...trpc.ai.providers.availableModels.queryOptions({ id }), staleTime: 0, retry: false }),
    onSuccess: (models) => toast.success("Ulanish ishlayapti", { description: `${models.length} ta model topildi` })
  });
}
