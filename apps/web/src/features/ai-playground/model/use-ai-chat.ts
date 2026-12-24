import { useEffect, useRef, useState } from "react";
import { AI_TRY_HISTORY_MAX, type AiTryEvent } from "@adliya/contracts";
import { useMutation } from "@tanstack/react-query";

import type { AiModel } from "@/entities/ai-model";

import { getErrorMessage, STREAMED, trpcClient } from "@/shared/api";

export interface ChatTurn {
  key: number;
  prompt: string;
  /** Each turn names its model: it can be changed in the middle of a conversation */
  modelName: string;
  answer: string;
  status: "waiting" | "thinking" | "writing" | "done" | "stopped" | "failed";
  summary?: Extract<AiTryEvent, { type: "done" }>;
  error?: string;
}

interface Question {
  model: AiModel;
  prompt: string;
  /** The turns to go on from */
  before: ChatTurn[];
}

function applyEvent(turn: ChatTurn, event: AiTryEvent): ChatTurn {
  switch (event.type) {
    case "thinking":
      return { ...turn, status: "thinking" };
    case "text":
      return { ...turn, status: "writing", answer: turn.answer + event.text };
    case "done":
      return { ...turn, status: "done", summary: event };
    default:
      return { ...turn, status: "failed", error: event.message };
  }
}

/** What the model is reminded of: a turn without an answer would leave two questions in a row, which some refuse. */
const historyOf = (turns: ChatTurn[]) =>
  turns
    .filter(({ answer }) => answer.trim() !== "")
    .slice(-AI_TRY_HISTORY_MAX)
    .map(({ prompt, answer }) => ({ prompt, answer }));

/**
 * A conversation with its settings, kept only in memory: it lives as long as the component that calls this, so a drawer
 * around the chat may close and open again. Unmounting stops the model.
 */
export function useAiChat() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [modelId, setModelId] = useState<string | null>(null);
  const [instructions, setInstructions] = useState("");
  const controller = useRef<AbortController>(null);
  const nextKey = useRef(0);
  useEffect(() => () => controller.current?.abort(), []);

  const { mutate, isPending: running } = useMutation({
    meta: { silentError: true },
    mutationFn: async ({ model, prompt, before }: Question) => {
      const key = nextKey.current++;
      const current = new AbortController();
      controller.current = current;
      const { signal } = current;
      const update = (change: (turn: ChatTurn) => ChatTurn) =>
        setTurns((all) => all.map((turn) => (turn.key === key ? change(turn) : turn)));

      setTurns([...before, { key, prompt, modelName: model.name, answer: "", status: "waiting" }]);
      try {
        const events = await trpcClient.ai.models.try.mutate(
          { id: model.id, instructions, history: historyOf(before), prompt },
          { signal, context: STREAMED }
        );
        for await (const event of events) update((turn) => applyEvent(turn, event));
        if (signal.aborted) update((turn) => ({ ...turn, status: "stopped" }));
      } catch (error) {
        if (signal.aborted) return update((turn) => ({ ...turn, status: "stopped" }));
        update((turn) => ({ ...turn, status: "failed", error: getErrorMessage(error) }));
        // For the global handler, which notices a lost session
        throw error;
      }
    }
  });

  const stop = () => controller.current?.abort();
  return {
    turns,
    running,
    modelId,
    setModelId,
    instructions,
    setInstructions,
    ask: (model: AiModel, prompt: string) => mutate({ model, prompt, before: turns }),
    /** Asks the last question again, in place of its answer */
    retry: (model: AiModel) => {
      const last = turns.at(-1);
      if (last) mutate({ model, prompt: last.prompt, before: turns.slice(0, -1) });
    },
    stop,
    clear: () => {
      stop();
      setTurns([]);
    }
  };
}

export type AiChat = ReturnType<typeof useAiChat>;
