import { type FormEvent, useState } from "react";
import { KNOWLEDGE_QUERY_MAX } from "@adliya/contracts";
import { ActionIcon, CloseButton, Group, TextInput, Tooltip } from "@mantine/core";
import { MagnifyingGlassIcon, SparkleIcon } from "@phosphor-icons/react";

export interface TextQuery {
  text: string;
  /** Otherwise by the very letters */
  byMeaning: boolean;
}

interface TextSearchProps {
  /** What is searched now; null when nothing is */
  query: TextQuery | null;
  onSearch: (query: TextQuery | null) => void;
}

/** One field and a button for each kind of search: it starts once the question is written. */
export function TextSearch({ query, onSearch }: TextSearchProps) {
  const current = query?.text ?? "";
  const [text, setText] = useState(current);
  const [shown, setShown] = useState(current);
  const byMeaning = query?.byMeaning ?? false;

  // Changed from outside, e.g. by the browser's back button
  if (current !== shown) {
    setShown(current);
    setText(current);
  }

  const search = (meaning: boolean) => onSearch(text.trim() ? { text: text.trim(), byMeaning: meaning } : null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Enter goes on with the kind chosen last
    search(byMeaning);
  };

  const clear = () => {
    setText("");
    onSearch(null);
  };

  return (
    <Group component="form" role="search" gap="xs" wrap="nowrap" onSubmit={submit}>
      <TextInput
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
        placeholder="So'z yoki savol yozing"
        maxLength={KNOWLEDGE_QUERY_MAX}
        rightSection={text ? <CloseButton size="sm" aria-label="Tozalash" onClick={clear} /> : null}
        flex={{ base: 1, sm: "none" }}
        w={{ sm: 420 }}
        aria-label="So'z yoki savol"
      />
      <Tooltip label="Qidirish">
        <ActionIcon
          size="input-sm"
          variant={byMeaning ? "default" : "filled"}
          disabled={!text.trim()}
          aria-label="Qidirish"
          aria-pressed={query !== null && !byMeaning}
          onClick={() => search(false)}
        >
          <MagnifyingGlassIcon size={18} />
        </ActionIcon>
      </Tooltip>
      <Tooltip label="AI qidiruv: mazmuni bo'yicha">
        <ActionIcon
          size="input-sm"
          variant={byMeaning ? "filled" : "default"}
          disabled={!text.trim()}
          aria-label="AI qidiruv"
          aria-pressed={byMeaning}
          onClick={() => search(true)}
        >
          <SparkleIcon size={18} />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}
