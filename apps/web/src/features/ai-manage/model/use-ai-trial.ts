import { useEffect, useRef, useState } from "react";
import type { AiTryEvent } from "@adliya/contracts";
import { useMutation } from "@tanstack/react-query";

import type { AiModel } from "@/entities/ai-model";

import { getErrorMessage, STREAMED, trpcClient } from "@/shared/api";

export interface AiTrialRun {
  key: number;
  modelName: string;
  text: string;
  status: "waiting" | "thinking" | "writing" | "done" | "stopped" | "failed";
  summary?: Extract<AiTryEvent, { type: "done" }>;
  error?: string;
}

function applyEvent(run: AiTrialRun, event: AiTryEvent): AiTrialRun {
  switch (event.type) {
    case "thinking":
      return { ...run, status: "thinking" };
    case "text":
      return { ...run, status: "writing", text: run.text + event.text };
    case "done":
      return { ...run, status: "done", summary: event };
    default:
      return { ...run, status: "failed", error: event.message };
  }
}

/** Asks models one at a time and keeps the answers, newest first, to compare them. Leaving stops the model. */
export function useAiTrial() {
  const [runs, setRuns] = useState<AiTrialRun[]>([]);
  const controller = useRef<AbortController>(null);
  const nextKey = useRef(0);
  useEffect(() => () => controller.current?.abort(), []);

  const { mutate: start, isPending: running } = useMutation({
    meta: { silentError: true },
    mutationFn: async ({ model, prompt }: { model: AiModel; prompt: string }) => {
      const key = nextKey.current++;
      const current = new AbortController();
      controller.current = current;
      const { signal } = current;
      const update = (change: (run: AiTrialRun) => AiTrialRun) =>
        setRuns((all) => all.map((run) => (run.key === key ? change(run) : run)));

      setRuns((all) => [{ key, modelName: model.name, text: "", status: "waiting" }, ...all]);
      try {
        const events = await trpcClient.ai.models.try.mutate({ id: model.id, prompt }, { signal, context: STREAMED });
        for await (const event of events) update((run) => applyEvent(run, event));
        if (signal.aborted) update((run) => ({ ...run, status: "stopped" }));
      } catch (error) {
        if (signal.aborted) return update((run) => ({ ...run, status: "stopped" }));
        update((run) => ({ ...run, status: "failed", error: getErrorMessage(error) }));
        // For the global handler, which notices a lost session
        throw error;
      }
    }
  });

  return { runs, running, start, stop: () => controller.current?.abort() };
}
