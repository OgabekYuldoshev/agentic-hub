import { type FormEvent, useState } from "react";
import { KNOWLEDGE_QUERY_MAX } from "@agentic-hub/contracts";
import { ActionIcon, CloseButton, Group, TextInput, Tooltip } from "@mantine/core";
import { SparkleIcon } from "@phosphor-icons/react";

interface AiSearchProps {
  /** What is searched now; null when nothing is */
  question: string | null;
  onSearch: (question: string | null) => void;
}

/** The search by meaning. It starts by the button or Enter, once the question is written. */
export function AiSearch({ question, onSearch }: AiSearchProps) {
  const current = question ?? "";
  const [text, setText] = useState(current);
  const [shown, setShown] = useState(current);

  // Changed from outside, e.g. by the browser's back button
  if (current !== shown) {
    setShown(current);
    setText(current);
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(text.trim() || null);
  };

  const clear = () => {
    setText("");
    onSearch(null);
  };

  return (
    <Group component="form" role="search" gap="xs" wrap="nowrap" w={{ base: "100%", sm: "auto" }} onSubmit={submit}>
      <TextInput
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
        placeholder="Savol yozing"
        maxLength={KNOWLEDGE_QUERY_MAX}
        rightSection={text ? <CloseButton size="sm" aria-label="Tozalash" onClick={clear} /> : null}
        flex={{ base: 1, sm: "none" }}
        w={{ sm: 380 }}
        aria-label="Savol"
      />
      <Tooltip label="AI qidiruv: mazmuni bo'yicha">
        <ActionIcon type="submit" size="input-sm" variant="filled" disabled={!text.trim()} aria-label="AI qidiruv">
          <SparkleIcon size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
