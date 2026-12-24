import { useEffect, useRef, useState } from "react";
import { ActionIcon, Stack, Text } from "@mantine/core";
import { ArrowDownIcon, ChatCircleTextIcon } from "@phosphor-icons/react";

import type { ChatTurn } from "../model/use-conversation.ts";
import classes from "./chat.module.scss";
import { ChatTurnView } from "./chat-turn-view.tsx";

/** This close to the end still counts as reading the end */
const NEAR_END_PX = 48;

interface ChatLogProps {
  /** Shown until the first question */
  title: string;
  text: string;
  turns: ChatTurn[];
  running: boolean;
  onRetry?: () => void;
}

/** Follows the answer as it grows, until the reader scrolls up. */
export function ChatLog({ title, text, turns, running, onRetry }: ChatLogProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const [following, setFollowing] = useState(true);
  const lastKey = turns.at(-1)?.key;

  const toEnd = () => viewport.current?.scrollTo({ top: viewport.current.scrollHeight });

  // A new question is always brought into view
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the last turn becomes another one
  useEffect(() => {
    setFollowing(true);
    toEnd();
  }, [lastKey]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the text grows
  useEffect(() => {
    if (following) toEnd();
  }, [turns]);

  if (turns.length === 0) {
    return (
      <Stack align="center" justify="center" gap={4} p="md" className={classes.welcome}>
        <ChatCircleTextIcon size={28} className={classes.welcomeIcon} />
        <Text size="sm" fw={600}>
          {title}
        </Text>
        <Text size="xs" c="dimmed" ta="center">
          {text}
        </Text>
      </Stack>
    );
  }

  return (
    <div className={classes.log}>
      <div
        ref={viewport}
        className={classes.viewport}
        onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) =>
          setFollowing(scrollHeight - scrollTop - clientHeight < NEAR_END_PX)
        }
      >
        <Stack gap="lg" className={classes.column}>
          {turns.map((turn, index) => (
            <ChatTurnView
              key={turn.key}
              turn={turn}
              // The header names who answers; here only a change of it in the middle of the conversation is worth a line
              renamed={index > 0 && turns[index - 1]?.modelName !== turn.modelName}
              onRetry={turn.key === lastKey && !running ? onRetry : undefined}
            />
          ))}
        </Stack>
      </div>
      {!following && (
        <ActionIcon
          variant="default"
          radius="xl"
          size="md"
          aria-label="Oxiriga o'tish"
          className={classes.toEnd}
          onClick={toEnd}
        >
          <ArrowDownIcon />
        </ActionIcon>
      )}
    </div>
  );
}
