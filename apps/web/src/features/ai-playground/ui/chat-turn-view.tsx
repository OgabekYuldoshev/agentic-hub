import { memo } from "react";
import { ActionIcon, CopyButton, Group, Loader, Stack, Text, Tooltip } from "@mantine/core";
import { ArrowClockwiseIcon, CheckIcon, CopyIcon } from "@phosphor-icons/react";
import dayjs from "dayjs";

import { Markdown } from "@/shared/ui/markdown";

import type { ChatTurn } from "../model/use-conversation.ts";
import classes from "./chat.module.scss";
import { TurnSources } from "./turn-sources.tsx";
import { TurnToolCalls } from "./turn-tool-calls.tsx";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** The short line under an answer, and all there is to know for its tooltip. */
function measuresOf({ summary }: ChatTurn): { short: string; full: string } | null {
  if (!summary) return null;
  const { firstTextMs, totalMs, inputTokens, outputTokens } = summary;
  const join = (parts: (string | false)[]) => parts.filter(Boolean).join(" · ");
  return {
    short: join([seconds(totalMs), outputTokens !== null && `${outputTokens} token`]),
    full: join([
      `Jami ${seconds(totalMs)}`,
      firstTextMs !== null && `birinchi so'z ${seconds(firstTextMs)}`,
      inputTokens !== null && `kirish ${inputTokens} token`,
      outputTokens !== null && `chiqish ${outputTokens} token`
    ])
  };
}

const PROGRESS: Partial<Record<ChatTurn["status"], string>> = {
  waiting: "Javob kutilmoqda…",
  thinking: "O'ylamoqda…",
  asking: "Tizimdan so'ramoqda…",
  writing: "Yozmoqda…"
};

function MessageTime({ at }: { at: Date }) {
  return (
    <Text component="time" dateTime={at.toISOString()} size="xs" c="dimmed" mx={4}>
      {dayjs(at).format("DD.MM.YYYY HH:mm")}
    </Text>
  );
}

interface ChatTurnViewProps {
  turn: ChatTurn;
  /** Somebody else answered the turn before */
  renamed: boolean;
  /** Given only for a finished last turn */
  onRetry?: () => void;
}

/** A question and its answer. Memoized: while one answer grows, the earlier ones stay as they are. */
export const ChatTurnView = memo(function ChatTurnView({ turn, renamed, onRetry }: ChatTurnViewProps) {
  const progress = PROGRESS[turn.status];
  const measures = measuresOf(turn);
  // Stopped before the first word: there is nothing to put in one
  const hasBubble = turn.status !== "stopped" || turn.answer !== "";

  return (
    <Stack gap="md">
      <Stack gap={4} align="flex-end">
        <Text size="sm" className={`${classes.bubble} ${classes.question}`}>
          {turn.prompt}
        </Text>
        <MessageTime at={turn.askedAt} />
      </Stack>
      <Stack gap={4} align="flex-start">
        {renamed && (
          <Text size="xs" c="dimmed">
            {turn.modelName}
          </Text>
        )}
        {turn.toolCalls.length > 0 && <TurnToolCalls calls={turn.toolCalls} />}
        {hasBubble && (
          <Stack gap={6} className={`${classes.bubble} ${classes.answer}`}>
            {turn.answer && <Markdown text={turn.answer} />}
            {turn.status === "done" && !turn.answer && (
              <Text size="sm" c="dimmed">
                Model matn qaytarmadi
              </Text>
            )}
            {turn.error && (
              <Text size="sm" c="red" role="alert">
                {turn.error}
              </Text>
            )}
            {turn.summary?.truncated && (
              <Text size="xs" c="orange">
                Javob token limitida uzildi
              </Text>
            )}
            {progress && (
              <Group gap="xs">
                <Loader size="xs" type="dots" />
                <Text size="xs" c="dimmed" role="status">
                  {progress}
                </Text>
              </Group>
            )}
          </Stack>
        )}
        {!progress && turn.sources && turn.answer && <TurnSources sources={turn.sources} answer={turn.answer} />}
        {!progress && (
          <Group gap={2}>
            {turn.answeredAt && <MessageTime at={turn.answeredAt} />}
            {turn.answer && (
              <CopyButton value={turn.answer}>
                {({ copied, copy }) => (
                  <Tooltip label={copied ? "Nusxalandi" : "Nusxalash"}>
                    <ActionIcon
                      variant="subtle"
                      size="sm"
                      color={copied ? "teal" : "gray"}
                      aria-label="Nusxalash"
                      onClick={copy}
                    >
                      {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                    </ActionIcon>
                  </Tooltip>
                )}
              </CopyButton>
            )}
            {onRetry && (
              <Tooltip label="Qayta so'rash">
                <ActionIcon variant="subtle" size="sm" color="gray" aria-label="Qayta so'rash" onClick={onRetry}>
                  <ArrowClockwiseIcon size={14} />
                </ActionIcon>
              </Tooltip>
            )}
            {turn.status === "stopped" && (
              <Text size="xs" c="dimmed" ml={4}>
                To'xtatildi
              </Text>
            )}
            {measures && (
              <Tooltip label={measures.full}>
                <Text size="xs" c="dimmed" ml={4}>
                  {measures.short}
                </Text>
              </Tooltip>
            )}
          </Group>
        )}
      </Stack>
    </Stack>
  );
});
