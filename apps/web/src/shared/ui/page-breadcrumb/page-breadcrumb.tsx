import type { ReactNode } from "react";
import { Link } from "react-router";
import { Anchor, Breadcrumbs, Group, Text } from "@mantine/core";

interface PageBreadcrumbProps {
  /** The list this page was opened from; the icon is the one it has in the menu */
  parent: { label: string; to: string; icon: ReactNode };
  /** What is open; left out while it loads */
  current?: string | null;
}

/** "Agentlar / FHDYO yordamchisi": the way back from a page of one record to its list, at the top of the page. */
export function PageBreadcrumb({ parent, current }: PageBreadcrumbProps) {
  return (
    <Breadcrumbs separator="/" separatorMargin={8}>
      <Anchor component={Link} to={parent.to} size="sm" c="dimmed">
        <Group gap={6} wrap="nowrap">
          {parent.icon}
          {parent.label}
        </Group>
      </Anchor>
      {current && (
        <Text size="sm" fw={500} truncate="end">
          {current}
        </Text>
      )}
    </Breadcrumbs>
  );
}
