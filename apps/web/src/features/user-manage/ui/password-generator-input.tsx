import { ActionIcon, CopyButton, Group, PasswordInput, type PasswordInputProps, Tooltip } from "@mantine/core";
import { CheckIcon, CopyIcon, MagicWandIcon } from "@phosphor-icons/react";

import { generatePassword } from "../lib/generate-password.ts";

interface PasswordGeneratorInputProps extends Omit<PasswordInputProps, "onChange"> {
  value?: string;
  onChange: (value: string) => void;
}

/** Password field with "generate" and "copy": an admin sets it once and hands it over. */
export function PasswordGeneratorInput({
  value = "",
  onChange,
  placeholder = "Kamida 8 ta belgi yoki «Parol yaratish»",
  ...props
}: PasswordGeneratorInputProps) {
  return (
    <PasswordInput
      autoComplete="new-password"
      placeholder={placeholder}
      {...props}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
      rightSectionWidth={92}
      rightSection={
        <Group gap={2} wrap="nowrap">
          <Tooltip label="Parol yaratish">
            <ActionIcon
              variant="filled"
              color="gray"
              aria-label="Parol yaratish"
              onClick={() => onChange(generatePassword())}
            >
              <MagicWandIcon />
            </ActionIcon>
          </Tooltip>
          <CopyButton value={value}>
            {({ copied, copy }) => (
              <Tooltip label={copied ? "Nusxalandi" : "Nusxalash"}>
                <ActionIcon
                  variant="filled"
                  color={copied ? "teal" : "gray"}
                  aria-label="Nusxalash"
                  disabled={!value}
                  onClick={copy}
                >
                  {copied ? <CheckIcon /> : <CopyIcon />}
                </ActionIcon>
              </Tooltip>
            )}
          </CopyButton>
        </Group>
      }
    />
  );
}
