import { memo } from "react";
import { ActionIcon, CopyButton, Group, Loader, Stack, Text, Tooltip } from "@mantine/core";
import { ArrowClockwiseIcon, CheckIcon, CopyIcon } from "@phosphor-icons/react";

import { Markdown } from "@/shared/ui/markdown";

import type { ChatTurn } from "../model/use-ai-chat.ts";
import classes from "./ai-playground.module.scss";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function summaryOf({ status, summary }: ChatTurn): string | null {
  if (status === "stopped") return "To'xtatildi";
  if (!summary) return null;
  const { firstTextMs, totalMs, inputTokens, outputTokens, truncated } = summary;
  return [
    `Jami ${seconds(totalMs)}`,
    firstTextMs !== null && `birinchi so'z ${seconds(firstTextMs)}`,
    inputTokens !== null && `kirish ${inputTokens} token`,
    outputTokens !== null && `chiqish ${outputTokens} token`,
    truncated && "javob token limitida uzildi"
  ]
    .filter(Boolean)
    .join(" · ");
}

const PROGRESS: Partial<Record<ChatTurn["status"], string>> = {
  waiting: "Javob kutilmoqda…",
  thinking: "O'ylamoqda…",
  writing: "Yozmoqda…"
};

interface ChatTurnViewProps {
  turn: ChatTurn;
  /** Given only for a finished last turn */
  onRetry?: () => void;
}

/** A question and its answer. Memoized: while one answer grows, the earlier ones stay as they are. */
export const ChatTurnView = memo(function ChatTurnView({ turn, onRetry }: ChatTurnViewProps) {
  const progress = PROGRESS[turn.status];
  const summary = summaryOf(turn);

  return (
    <Stack gap="md">
      <Text size="sm" className={classes.question}>
        {turn.prompt}
      </Text>
      <Stack gap="xs">
        <Group gap="xs">
          <Text fw={600} size="sm">
            {turn.modelName}
          </Text>
          {progress && (
            <>
              <Loader size={14} />
              <Text size="xs" c="dimmed" role="status">
                {progress}
              </Text>
            </>
          )}
        </Group>
        {turn.answer && <Markdown text={turn.answer} />}
        {turn.status === "done" && !turn.answer && (
          <Text size="sm" c="dimmed">
            Model matn qaytarmadi
          </Text>
        )}
        {turn.error && (
          <Text size="sm" c="red" role="alert" className={classes.error}>
            {turn.error}
          </Text>
        )}
        {!progress && (
          <Group gap={4}>
            {turn.answer && (
              <CopyButton value={turn.answer}>
                {({ copied, copy }) => (
                  <Tooltip label={copied ? "Nusxalandi" : "Nusxalash"}>
                    <ActionIcon variant="subtle" color={copied ? "teal" : "gray"} aria-label="Nusxalash" onClick={copy}>
                      {copied ? <CheckIcon /> : <CopyIcon />}
                    </ActionIcon>
                  </Tooltip>
                )}
              </CopyButton>
            )}
            {onRetry && (
              <Tooltip label="Tanlangan modeldan qayta so'rash">
                <ActionIcon variant="subtle" color="gray" aria-label="Qayta so'rash" onClick={onRetry}>
                  <ArrowClockwiseIcon />
                </ActionIcon>
              </Tooltip>
            )}
            {summary && (
              <Text size="xs" c="dimmed" ml={4}>
                {summary}
              </Text>
            )}
          </Group>
        )}
      </Stack>
    </Stack>
  );
});
