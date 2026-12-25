import { useState } from "react";
import { PERMISSION_CODES, type Permission } from "@agentic-hub/contracts";
import { Badge, Checkbox, Group, Input, Paper, Stack, Text, TextInput } from "@mantine/core";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";

import { useCan } from "@/entities/session";

import { groupPermissions } from "../lib/group-permissions.ts";

interface PermissionPickerProps {
  value: Permission[];
  onChange: (codes: Permission[]) => void;
  disabled?: boolean;
}

/** Permissions grouped by area, each group toggled at once; a text filter finds one fast. */
export function PermissionPicker({ value, onChange, disabled }: PermissionPickerProps) {
  const can = useCan();
  const [search, setSearch] = useState("");
  const groups = groupPermissions(search);
  const selected = new Set(value);

  const setMany = (codes: Permission[], checked: boolean) => {
    const next = new Set(value);
    for (const code of codes) {
      if (checked) next.add(code);
      else next.delete(code);
    }
    // In the catalogue's order, so the same choice always compares equal
    onChange(PERMISSION_CODES.filter((code) => next.has(code)));
  };

  return (
    <Input.Wrapper
      label={
        <Group gap="xs">
          Ruxsatlar
          <Badge size="sm" variant="light">
            {value.length} / {PERMISSION_CODES.length}
          </Badge>
        </Group>
      }
    >
      <Stack gap="xs" mt={6}>
        <TextInput
          size="xs"
          placeholder="Ruxsatni qidirish"
          aria-label="Ruxsatni qidirish"
          leftSection={<MagnifyingGlassIcon />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
        {groups.map((group) => {
          const codes = group.permissions.map(({ code }) => code);
          // Nobody gives or takes a permission they do not hold: the server would refuse
          const editable = codes.filter((code) => can(code));
          const checkedCount = codes.filter((code) => selected.has(code)).length;

          return (
            <Paper key={group.key} p="sm">
              <Checkbox
                label={
                  <Text fw={600} size="sm">
                    {group.label}
                  </Text>
                }
                checked={checkedCount === codes.length}
                indeterminate={checkedCount > 0 && checkedCount < codes.length}
                onChange={(event) => setMany(editable, event.currentTarget.checked)}
                disabled={disabled || editable.length === 0}
                mb="xs"
              />
              <Stack gap={6} pl="lg">
                {group.permissions.map(({ code, label }) => (
                  <Checkbox
                    key={code}
                    size="sm"
                    label={label}
                    description={code}
                    checked={selected.has(code)}
                    onChange={(event) => setMany([code], event.currentTarget.checked)}
                    disabled={disabled || !can(code)}
                  />
                ))}
              </Stack>
            </Paper>
          );
        })}
        {groups.length === 0 && (
          <Text size="sm" c="dimmed">
            Ruxsat topilmadi
          </Text>
        )}
      </Stack>
    </Input.Wrapper>
  );
}
