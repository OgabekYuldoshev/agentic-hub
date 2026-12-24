import { type KeyboardEvent, useState } from "react";
import { AI_PROMPT_MAX } from "@adliya/contracts";
import { ActionIcon, Box, Text, Textarea, Tooltip } from "@mantine/core";
import { ArrowUpIcon, StopIcon } from "@phosphor-icons/react";

import classes from "./chat.module.scss";

interface ChatComposerProps {
  running: boolean;
  disabled: boolean;
  onSend: (prompt: string) => void;
  onStop: () => void;
}

export function ChatComposer({ running, disabled, onSend, onStop }: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const prompt = draft.trim();

  const send = () => {
    if (running || disabled || !prompt) return;
    onSend(prompt);
    setDraft("");
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // Enter also confirms a word in an input method editor
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <Box p="sm" className={classes.composer}>
      <div className={classes.column}>
        <Textarea
          aria-label="Savol"
          placeholder="Savolingizni yozing"
          autosize
          minRows={1}
          maxRows={8}
          size="md"
          maxLength={AI_PROMPT_MAX}
          data-autofocus
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          rightSectionWidth={48}
          rightSectionProps={{ className: classes.send }}
          rightSection={
            running ? (
              <Tooltip label="To'xtatish">
                <ActionIcon color="gray" size="lg" aria-label="To'xtatish" onClick={onStop}>
                  <StopIcon weight="fill" />
                </ActionIcon>
              </Tooltip>
            ) : (
              <ActionIcon
                variant="filled"
                size="lg"
                aria-label="Yuborish"
                disabled={disabled || !prompt}
                onClick={send}
              >
                <ArrowUpIcon weight="bold" />
              </ActionIcon>
            )
          }
        />
        <Text size="xs" c="dimmed" mt={6} visibleFrom="sm">
          Enter — yuborish, Shift + Enter — yangi qator
        </Text>
      </div>
    </Box>
  );
}
