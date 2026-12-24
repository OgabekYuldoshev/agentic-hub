import type { Answerer, Conversation } from "../model/use-conversation.ts";
import { ChatComposer } from "./chat-composer.tsx";
import { ChatLog } from "./chat-log.tsx";

interface ChatProps {
  conversation: Conversation;
  /** Null: nobody can answer yet, questions cannot be sent */
  answerer: Answerer | null;
  /** Shown until the first question */
  title: string;
  text: string;
}

/** The conversation and the question field. Fills the height of its flex column. */
export function Chat({ conversation, answerer, ...welcome }: ChatProps) {
  const { turns, running, ask, retry, stop } = conversation;
  const send = (prompt: string) => answerer && ask(answerer, prompt);

  return (
    <>
      <ChatLog {...welcome} turns={turns} running={running} onRetry={answerer ? () => retry(answerer) : undefined} />
      <ChatComposer running={running} disabled={!answerer} onSend={send} onStop={stop} />
    </>
  );
}
