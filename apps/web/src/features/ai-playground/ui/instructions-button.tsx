import { useState } from "react";
import { AI_PROMPT_MAX } from "@adliya/contracts";
import { Button, Popover, Textarea } from "@mantine/core";
import { SlidersHorizontalIcon } from "@phosphor-icons/react";

import { useDialogOverDrawer } from "@/shared/ui/side-drawer";

/** The system prompt. Coloured while there is one, so that it is not forgotten. */
export function InstructionsButton({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [opened, setOpened] = useState(false);
  useDialogOverDrawer(opened);
  const isSet = value.trim() !== "";
  return (
    <Popover position="bottom-end" width={360} trapFocus opened={opened} onChange={setOpened}>
      <Popover.Target>
        <Button
          variant={isSet ? "light" : undefined}
          color={isSet ? undefined : "gray"}
          onClick={() => setOpened((value) => !value)}
          leftSection={<SlidersHorizontalIcon />}
        >
          Ko'rsatma
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Textarea
          label="Modelga ko'rsatma"
          description="Har bir savol bilan birga yuboriladi"
          placeholder="Model o'zini qanday tutishi kerakligini yozing"
          autosize
          minRows={4}
          maxRows={12}
          maxLength={AI_PROMPT_MAX}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      </Popover.Dropdown>
    </Popover>
  );
}
