import { useEffect, useRef, useState } from "react";
import { CloseButton, TextInput, type TextInputProps } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";

interface SearchInputProps extends Omit<TextInputProps, "value" | "defaultValue" | "onChange"> {
  /** Committed value (e.g. a URL param); `null` when empty */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Debounce before committing, so each keystroke does not fire a request */
  delay?: number;
}

/** Instant typing, debounced commit; Escape or the clear button empties it immediately. */
export function SearchInput({ value, onChange, delay = 300, placeholder = "Qidirish...", ...props }: SearchInputProps) {
  const [text, setText] = useState(value ?? "");
  const committed = useRef(value);
  const commit = useDebouncedCallback((next: string) => {
    committed.current = next.trim() || null;
    onChange(committed.current);
  }, delay);

  // Outside changes (filters reset, back/forward) win over the local text
  useEffect(() => {
    if (value === committed.current) return;
    committed.current = value;
    setText(value ?? "");
  }, [value]);

  const clear = () => {
    commit.cancel();
    setText("");
    committed.current = null;
    onChange(null);
  };

  return (
    <TextInput
      {...props}
      value={text}
      placeholder={placeholder}
      leftSection={<MagnifyingGlassIcon />}
      rightSection={text ? <CloseButton size="sm" aria-label="Tozalash" onClick={clear} /> : null}
      onChange={(event) => {
        setText(event.currentTarget.value);
        commit(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && text) clear();
      }}
    />
  );
}
