import type { ReactNode } from "react";
import { Code, Container, Group, type MantineColor, Stack, Text, ThemeIcon, Title } from "@mantine/core";

import classes from "./status-screen.module.scss";

interface StatusScreenProps {
  icon: ReactNode;
  color: MantineColor;
  title: string;
  description: ReactNode;
  /** Buttons: always give the user a way forward (home, back, retry, log out) */
  actions: ReactNode;
  /** Technical detail; rendered only in development, collapsed */
  details?: string;
}

/** Full-width message for 404, 403 and unexpected errors, one look everywhere. */
export function StatusScreen({ icon, color, title, description, actions, details }: StatusScreenProps) {
  return (
    <Container size="sm" py="xl" mih="calc(100dvh - 120px)" display="flex" style={{ alignItems: "center" }}>
      <Stack w="100%" align="center" gap="md" ta="center">
        <ThemeIcon size={64} radius="xl" variant="light" color={color}>
          {icon}
        </ThemeIcon>
        <Title order={2}>{title}</Title>
        <Text c="dimmed" maw={460}>
          {description}
        </Text>
        <Group justify="center" gap="sm" mt="xs">
          {actions}
        </Group>
        {import.meta.env.DEV && details && (
          <details className={classes.details}>
            <summary>Texnik tafsilotlar (faqat dev rejimda)</summary>
            <Code block mt="xs">
              {details}
            </Code>
          </details>
        )}
      </Stack>
    </Container>
  );
}
