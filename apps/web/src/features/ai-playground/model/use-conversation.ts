import { useEffect, useRef, useState } from "react";
import { AI_TRY_HISTORY_MAX, type AiTryEvent, type KnowledgePassage } from "@agentic-hub/contracts";
import { useMutation } from "@tanstack/react-query";

import { getErrorMessage } from "@/shared/api";

/** One question of an agent to another system. */
export interface ToolCall {
  id: string;
  title: string;
  serverName: string;
  input: unknown;
  /** Undefined while the system has not answered */
  result?: { ok: boolean; output: string; ms: number };
}

export interface ChatTurn {
  key: number;
  prompt: string;
  askedAt: Date;
  /** When the answer ended, whole or not */
  answeredAt?: Date;
  /** Each turn names who answered: it can be changed in the middle of a conversation */
  modelName: string;
  answer: string;
  /** What was found in the knowledge bases; undefined: nothing was searched */
  sources?: KnowledgePassage[];
  toolCalls: ToolCall[];
  status: "waiting" | "thinking" | "asking" | "writing" | "done" | "stopped" | "failed";
  summary?: Extract<AiTryEvent, { type: "done" }>;
  error?: string;
}

/** Who answers: a bare model or an agent. */
export interface Answerer {
  name: string;
  ask: (
    question: { history: { prompt: string; answer: string }[]; prompt: string },
    signal: AbortSignal
  ) => Promise<AsyncIterable<AiTryEvent>>;
}

interface Question {
  answerer: Answerer;
  prompt: string;
  /** The turns to go on from */
  before: ChatTurn[];
}

function applyEvent(turn: ChatTurn, event: AiTryEvent): ChatTurn {
  switch (event.type) {
    case "sources":
      return { ...turn, sources: event.sources };
    case "thinking":
      return { ...turn, status: "thinking" };
    case "tool-call": {
      const { callId: id, title, serverName, input } = event;
      return { ...turn, status: "asking", toolCalls: [...turn.toolCalls, { id, title, serverName, input }] };
    }
    case "tool-result": {
      const { callId, ok, output, ms } = event;
      const toolCalls = turn.toolCalls.map((call) =>
        call.id === callId ? { ...call, result: { ok, output, ms } } : call
      );
      return { ...turn, toolCalls, status: toolCalls.every(({ result }) => result) ? "waiting" : "asking" };
    }
    case "text":
      return { ...turn, status: "writing", answer: turn.answer + event.text };
    case "done":
      return { ...turn, status: "done", answeredAt: new Date(), summary: event };
    default:
      return { ...turn, status: "failed", answeredAt: new Date(), error: event.message };
  }
}

const stopped = (turn: ChatTurn): ChatTurn => ({ ...turn, status: "stopped", answeredAt: new Date() });

/** What the model is reminded of: a turn without an answer would leave two questions in a row, which some refuse. */
const historyOf = (turns: ChatTurn[]) =>
  turns
    .filter(({ answer }) => answer.trim() !== "")
    .slice(-AI_TRY_HISTORY_MAX)
    .map(({ prompt, answer }) => ({ prompt, answer }));

/** A conversation kept only in memory, as long as the component that calls this. Unmounting stops the answer. */
export function useConversation() {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const controller = useRef<AbortController>(null);
  const nextKey = useRef(0);
  useEffect(() => () => controller.current?.abort(), []);

  const { mutate, isPending: running } = useMutation({
    meta: { silentError: true },
    mutationFn: async ({ answerer, prompt, before }: Question) => {
      const key = nextKey.current++;
      const current = new AbortController();
      controller.current = current;
      const { signal } = current;
      const update = (change: (turn: ChatTurn) => ChatTurn) =>
        setTurns((all) => all.map((turn) => (turn.key === key ? change(turn) : turn)));

      setTurns([
        ...before,
        { key, prompt, askedAt: new Date(), modelName: answerer.name, answer: "", toolCalls: [], status: "waiting" }
      ]);
      try {
        const events = await answerer.ask({ history: historyOf(before), prompt }, signal);
        for await (const event of events) update((turn) => applyEvent(turn, event));
        if (signal.aborted) update(stopped);
      } catch (error) {
        if (signal.aborted) return update(stopped);
        update((turn) => ({ ...turn, status: "failed", answeredAt: new Date(), error: getErrorMessage(error) }));
        // For the global handler, which notices a lost session
        throw error;
      }
    }
  });

  const stop = () => controller.current?.abort();
  return {
    turns,
    running,
    ask: (answerer: Answerer, prompt: string) => mutate({ answerer, prompt, before: turns }),
    /** Asks the last question again, in place of its answer */
    retry: (answerer: Answerer) => {
      const last = turns.at(-1);
      if (last) mutate({ answerer, prompt: last.prompt, before: turns.slice(0, -1) });
    },
    stop,
    clear: () => {
      stop();
      setTurns([]);
    }
  };
}

export type Conversation = ReturnType<typeof useConversation>;
