import { useEffect, useRef, useState } from "react";
import { ActionIcon, Button, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import { ArrowDownIcon, ChatCircleTextIcon } from "@phosphor-icons/react";

import type { ChatTurn } from "../model/use-ai-chat.ts";
import classes from "./ai-playground.module.scss";
import { ChatTurnView } from "./chat-turn-view.tsx";

const SUGGESTIONS = [
  "Nikohni qayd etish uchun qanday hujjatlar kerak?",
  "Mehnat shartnomasi va fuqarolik-huquqiy shartnoma farqini jadvalda ko'rsat",
  "Fuqaroning murojaatiga rasmiy javob xati namunasini yoz"
];

/** This close to the end still counts as reading the end */
const NEAR_END_PX = 48;

interface ChatLogProps {
  turns: ChatTurn[];
  running: boolean;
  onRetry: () => void;
  onSuggest: (prompt: string) => void;
}

/** Follows the answer as it grows, until the reader scrolls up. */
export function ChatLog({ turns, running, onRetry, onSuggest }: ChatLogProps) {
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
      <Stack align="center" justify="center" gap="md" p="md" className={classes.welcome}>
        <ThemeIcon variant="light" size={48} radius="xl">
          <ChatCircleTextIcon size={26} />
        </ThemeIcon>
        <Stack gap={4} align="center">
          <Title order={4}>Modelni sinab ko'ring</Title>
          <Text size="sm" c="dimmed" ta="center">
            Suhbat saqlanmaydi: bo'limdan chiqsangiz, o'chib ketadi
          </Text>
        </Stack>
        <Stack gap="xs" w="100%" maw={520}>
          {SUGGESTIONS.map((prompt) => (
            <Button
              key={prompt}
              variant="default"
              h="auto"
              py="xs"
              classNames={{ label: classes.suggestion }}
              disabled={running}
              onClick={() => onSuggest(prompt)}
            >
              {prompt}
            </Button>
          ))}
        </Stack>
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
        <Stack gap="xl" className={classes.column}>
          {turns.map((turn) => (
            <ChatTurnView key={turn.key} turn={turn} onRetry={turn.key === lastKey && !running ? onRetry : undefined} />
          ))}
        </Stack>
      </div>
      {!following && (
        <ActionIcon
          variant="default"
          radius="xl"
          size="lg"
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
