import type { ReactNode } from "react";
import { Paper, Stack, Text, ThemeIcon, Title } from "@mantine/core";

interface AuthCardProps {
  icon?: ReactNode;
  /** Replaces the tinted icon tile, e.g. with the logo mark */
  mark?: ReactNode;
  iconColor?: string;
  title: string;
  description: ReactNode;
  children: ReactNode;
}

/** Centered card shared by the auth pages. */
export function AuthCard({ icon, mark, iconColor, title, description, children }: AuthCardProps) {
  return (
    <Paper p="xl" radius="md" shadow="xs">
      <Stack gap="xl">
        <Stack align="center" gap="xs" ta="center">
          {mark ?? (
            <ThemeIcon size={48} radius="md" variant="light" color={iconColor}>
              {icon}
            </ThemeIcon>
          )}
          <Title order={3}>{title}</Title>
          <Text size="sm" c="dimmed">
            {description}
          </Text>
        </Stack>
        {children}
      </Stack>
    </Paper>
  );
}
