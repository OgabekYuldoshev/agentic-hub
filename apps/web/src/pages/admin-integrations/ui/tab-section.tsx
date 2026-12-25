import type { ReactNode } from "react";
import { Group, Stack, Text } from "@mantine/core";

interface TabSectionProps {
  tabs: ReactNode;
  /** One line on what the section is for */
  description: string;
  /** On the right of the tabs */
  actions?: ReactNode;
  children: ReactNode;
}

/** The page's tabs share a row with the open section's own actions. */
export function TabSection({ tabs, description, actions, children }: TabSectionProps) {
  return (
    <Stack gap="md">
      <Group justify="space-between" gap="sm">
        {tabs}
        {actions}
      </Group>
      <Text size="sm" c="dimmed">
        {description}
      </Text>
      {children}
    </Stack>
  );
}
