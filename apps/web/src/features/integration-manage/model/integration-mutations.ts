import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Integration } from "@/entities/integration";

import { trpc } from "@/shared/api";

function useSaved(message: string) {
  const queryClient = useQueryClient();
  return {
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.integrations.pathKey() });
      toast.success(message);
    }
  };
}

const inForm = { meta: { silentError: true } };

export const useCreateIntegration = () =>
  useMutation(trpc.integrations.create.mutationOptions({ ...inForm, ...useSaved("Integratsiya qo'shildi") }));

export const useUpdateIntegration = () =>
  useMutation(trpc.integrations.update.mutationOptions({ ...inForm, ...useSaved("O'zgarishlar saqlandi") }));

export const useDeleteIntegration = () =>
  useMutation(trpc.integrations.remove.mutationOptions(useSaved("Integratsiya o'chirildi")));

export const useCreateIntegrationKey = () =>
  useMutation(trpc.integrations.createKey.mutationOptions({ ...inForm, ...useSaved("Kalit yaratildi") }));

export const useDeleteIntegrationKey = () =>
  useMutation(trpc.integrations.removeKey.mutationOptions(useSaved("Kalit o'chirildi")));

/** Saved with every addition and removal; what was chosen last is shown before the server has answered. */
export function useIntegrationAgents({ id, agents }: Integration) {
  const queryClient = useQueryClient();
  const { mutate, variables, isPending } = useMutation(
    trpc.integrations.setAgents.mutationOptions({
      // One after another: the last choice must also be the last one saved
      scope: { id: `integration-agents-${id}` },
      onSuccess: (saved) => {
        queryClient.setQueryData(trpc.integrations.get.queryKey({ id }), saved);
        return queryClient.invalidateQueries({ queryKey: trpc.integrations.list.queryKey() });
      }
    })
  );
  const agentIds = isPending ? variables.agentIds : agents.map((agent) => agent.id);
  return { agentIds, setAgentIds: (next: string[]) => mutate({ id, agentIds: next }) };
}
