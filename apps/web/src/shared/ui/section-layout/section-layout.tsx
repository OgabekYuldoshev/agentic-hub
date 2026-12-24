import type { ReactNode } from "react";
import { Link } from "react-router";
import { Grid, Group, NavLink, Paper, Stack, Text, Title } from "@mantine/core";

import { useActiveInView } from "@/shared/lib";

import classes from "./section-layout.module.scss";

interface SectionNavItem<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
  /** Where the item leads; may carry query params the page keeps across sections */
  to: string;
  /** On the right of the label, e.g. a count of items waiting */
  badge?: ReactNode;
}

interface SectionLayoutProps<T extends string> {
  items: SectionNavItem<T>[];
  active: T;
  /** Names the menu for screen readers, e.g. "Profil bo'limlari" */
  label: string;
  children: ReactNode;
}

interface SectionCardProps {
  title: string;
  /** One line on what the card is for */
  description?: ReactNode;
  /** Top right, beside the title */
  actions?: ReactNode;
  /** Takes all the height of its flex column */
  fill?: boolean;
  children: ReactNode;
}

/**
 * A page split into sections, each at its own URL: the menu on the left stays in view while the section scrolls.
 * On phones the menu is one line above the section and scrolls sideways.
 */
export function SectionLayout<T extends string>({ items, active, label, children }: SectionLayoutProps<T>) {
  const menuRef = useActiveInView<HTMLDivElement>(active);

  return (
    <Grid gap={{ base: "md", sm: "lg" }} align="flex-start">
      <Grid.Col span={{ base: 12, sm: 4, lg: 3 }} className={classes.nav}>
        <Paper ref={menuRef} component="nav" aria-label={label} withBorder radius="md" p={4} className={classes.menu}>
          {items.map((item) => (
            <NavLink
              key={item.value}
              component={Link}
              to={item.to}
              label={item.label}
              leftSection={item.icon}
              rightSection={item.badge}
              active={item.value === active}
              aria-current={item.value === active ? "page" : undefined}
              variant="light"
              className={classes.item}
            />
          ))}
        </Paper>
      </Grid.Col>
      <Grid.Col span={{ base: 12, sm: 8, lg: 9 }}>{children}</Grid.Col>
    </Grid>
  );
}

/** A section's title, one line on what it is for, and its actions on the right. Above a table or inside a card. */
export function SectionHeader({ title, description, actions }: Omit<SectionCardProps, "children" | "fill">) {
  return (
    <Group justify="space-between" align="flex-start" gap="sm">
      {/* Beside the actions while there is room for a readable line, above them on phones */}
      <Stack gap={2} flex="1 1 260px" miw={0}>
        <Title order={5}>{title}</Title>
        {description && (
          <Text size="sm" c="dimmed">
            {description}
          </Text>
        )}
      </Stack>
      {actions}
    </Group>
  );
}

/** One card of a section: its header, then its content (a form, a list). Tables come with their own frame. */
export function SectionCard({ title, description, actions, fill = false, children }: SectionCardProps) {
  return (
    <Paper withBorder radius="md" p="lg" className={fill ? classes.fill : undefined}>
      <Stack gap="md" className={fill ? classes.fill : undefined}>
        <SectionHeader title={title} description={description} actions={actions} />
        {children}
      </Stack>
    </Paper>
  );
}

export type { SectionNavItem };
