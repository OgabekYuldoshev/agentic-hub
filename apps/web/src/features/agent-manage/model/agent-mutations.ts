import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Agent } from "@/entities/agent";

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

/**
 * What is attached to an agent, saved by every change of it. Changes show at once and are sent one after another; a
 * refused one goes back to what is saved.
 */
export function useAttachments(agent: Agent, field: "knowledgeBaseIds" | "toolIds") {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<string[] | null>(null);
  const { mutate } = useMutation(
    trpc.agents.configure.mutationOptions({
      scope: { id: `agent-${agent.id}-${field}` },
      // No message: the change is on the screen already. A refusal is told, and shows what is really saved
      onSettled: () => queryClient.invalidateQueries({ queryKey: trpc.agents.pathKey() })
    })
  );
  const saved = field === "toolIds" ? agent.tools : agent.knowledgeBases;
  const change = (ids: string[]) => {
    setPending(ids);
    // Called for the last change only: by then the agent is loaded anew
    mutate({ id: agent.id, [field]: ids }, { onSettled: () => setPending(null) });
  };
  return { ids: pending ?? saved.map(({ id }) => id), change };
}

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
