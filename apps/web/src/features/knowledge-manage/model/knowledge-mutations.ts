import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { trpc } from "@/shared/api";

function useSaved(message: string) {
  const queryClient = useQueryClient();
  return {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.knowledge.pathKey() });
      toast.success(message);
    }
  };
}

const inForm = { meta: { silentError: true } };

export const useCreateKnowledgeBase = () =>
  useMutation(trpc.knowledge.bases.create.mutationOptions({ ...inForm, ...useSaved("Bilim bazasi yaratildi") }));

export const useUpdateKnowledgeBase = () =>
  useMutation(trpc.knowledge.bases.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useDeleteKnowledgeBase = () =>
  useMutation(trpc.knowledge.bases.remove.mutationOptions(useSaved("Bilim bazasi o'chirildi")));

export const useRetryDocument = () =>
  useMutation(trpc.knowledge.documents.retry.mutationOptions(useSaved("Hujjat navbatga qo'yildi")));

export const useDeleteDocument = () =>
  useMutation(trpc.knowledge.documents.remove.mutationOptions(useSaved("Hujjat o'chirildi")));
