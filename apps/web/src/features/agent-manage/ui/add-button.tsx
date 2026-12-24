import { useState } from "react";
import { Button, Combobox, ScrollArea, Text, useCombobox } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";

import type { Choice } from "./chosen-table.tsx";

interface AddButtonProps {
  /** What it adds, for screen readers: the button itself is short */
  label: string;
  /** What can still be added */
  choices: Choice[];
  onAdd: (id: string) => void;
  disabled?: boolean;
  /** Said when there is nothing left to add */
  empty: string;
}

function ChoiceOption({ id, title, description }: Choice) {
  return (
    <Combobox.Option value={id}>
      <Text size="sm" style={{ overflowWrap: "anywhere" }}>
        {title}
      </Text>
      {description && (
        <Text size="xs" c="dimmed" lineClamp={1}>
          {description}
        </Text>
      )}
    </Combobox.Option>
  );
}

/** Opens a searchable list to add from. */
export function AddButton({ label, choices, onAdd, disabled, empty }: AddButtonProps) {
  const [search, setSearch] = useState("");
  const combobox = useCombobox({
    onDropdownClose: () => {
      combobox.resetSelectedOption();
      setSearch("");
    },
    onDropdownOpen: () => combobox.focusSearchInput()
  });
  const query = search.trim().toLowerCase();
  const found = choices.filter(({ title, description }) =>
    `${title} ${description ?? ""}`.toLowerCase().includes(query)
  );
  return (
    <Combobox
      store={combobox}
      onOptionSubmit={(id) => {
        onAdd(id);
        combobox.closeDropdown();
      }}
      disabled={disabled}
      width="min(420px, calc(100vw - 2rem))"
      position="bottom-end"
      shadow="md"
      withinPortal
    >
      <Combobox.Target withAriaAttributes={false}>
        <Button
          variant="light"
          leftSection={<PlusIcon size={16} />}
          disabled={disabled}
          aria-label={label}
          aria-haspopup="listbox"
          aria-expanded={combobox.dropdownOpened}
          onClick={() => combobox.toggleDropdown()}
          style={{ flexShrink: 0 }}
        >
          Qo'shish
        </Button>
      </Combobox.Target>
      <Combobox.Dropdown>
        <Combobox.Search
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
            combobox.updateSelectedOptionIndex();
          }}
          placeholder="Qidirish"
          aria-label="Qidirish"
        />
        <Combobox.Options aria-label={label}>
          <ScrollArea.Autosize mah={320} type="scroll">
            {found.length === 0 && (
              <Combobox.Empty>{choices.length === 0 ? empty : "Hech narsa topilmadi"}</Combobox.Empty>
            )}
            {found.map((choice) => (
              <ChoiceOption key={choice.id} {...choice} />
            ))}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
