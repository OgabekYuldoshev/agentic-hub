import { type KeyboardEvent, useState } from "react";
import { AI_PROMPT_MAX } from "@agentic-hub/contracts";
import { ActionIcon, Textarea, Tooltip } from "@mantine/core";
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
    <div className={classes.composer}>
      <div className={classes.field}>
        <Textarea
          variant="unstyled"
          aria-label="Savol"
          placeholder="Savolingizni yozing"
          autosize
          minRows={1}
          maxRows={8}
          maxLength={AI_PROMPT_MAX}
          classNames={{ root: classes.input, input: classes.text }}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={onKeyDown}
        />
        {running ? (
          <Tooltip label="To'xtatish">
            <ActionIcon color="gray" radius="xl" aria-label="To'xtatish" onClick={onStop}>
              <StopIcon weight="fill" />
            </ActionIcon>
          </Tooltip>
        ) : (
          <Tooltip label="Enter — yuborish, Shift + Enter — yangi qator">
            <ActionIcon radius="xl" aria-label="Yuborish" disabled={disabled || !prompt} onClick={send}>
              <ArrowUpIcon weight="bold" />
            </ActionIcon>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
