import type { ReactNode } from "react";
import { Link } from "react-router";
import { Anchor, Breadcrumbs, Group, Text } from "@mantine/core";

interface PageBreadcrumbProps {
  /** The list this page was opened from; the icon is the one it has in the menu */
  parent: { label: string; to: string; icon: ReactNode };
  /** A record between the two, when one is opened from the page of another */
  via?: { label: string; to: string };
  /** What is open; left out while it loads */
  current?: string | null;
}

/** "Agentlar / FHDYO yordamchisi": the way back from a page of one record to its list, at the top of the page. */
export function PageBreadcrumb({ parent, via, current }: PageBreadcrumbProps) {
  return (
    <Breadcrumbs separator="/" separatorMargin={8}>
      <Anchor component={Link} to={parent.to} size="sm" c="dimmed">
        <Group gap={6} wrap="nowrap">
          {parent.icon}
          {parent.label}
        </Group>
      </Anchor>
      {via && (
        <Anchor component={Link} to={via.to} size="sm" c="dimmed" truncate="end">
          {via.label}
        </Anchor>
      )}
      {current && (
        <Text size="sm" fw={500} truncate="end">
          {current}
        </Text>
      )}
    </Breadcrumbs>
  );
}
