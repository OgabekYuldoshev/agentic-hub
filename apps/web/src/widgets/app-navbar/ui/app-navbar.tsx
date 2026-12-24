import { AppShell, Burger, Group, ScrollArea, Stack, Text } from "@mantine/core";

import { useCan } from "@/entities/session";

import { HEADER_HEIGHT } from "@/shared/config/layout.ts";
import { Logo } from "@/shared/ui/logo";

import { NAVIGATION } from "../config/navigation.ts";
import classes from "./app-navbar.module.scss";
import { NavItem } from "./nav-item.tsx";
import { UserMenu } from "./user-menu.tsx";

interface AppNavbarProps {
  /** Icon-only mode (desktop) */
  mini: boolean;
  /** Closes the drawer on phones: called by its burger and after a link click */
  onClose: () => void;
}

export function AppNavbar({ mini, onClose }: AppNavbarProps) {
  const can = useCan();
  const align = mini ? "center" : "stretch";
  const groups = NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter(({ permission }) => !permission || can(permission))
  })).filter((group) => group.items.length > 0);

  return (
    <AppShell.Navbar>
      {/* The height includes the border, as in the header: their lines meet */}
      <AppShell.Section h={HEADER_HEIGHT} className={classes.brand}>
        <Group h="100%" px="md" justify={mini ? "center" : "space-between"} wrap="nowrap">
          <Logo withText={!mini} />
          <Burger opened onClick={onClose} hiddenFrom="sm" size="sm" aria-label="Menyuni yopish" />
        </Group>
      </AppShell.Section>

      <AppShell.Section grow component={ScrollArea} scrollbars="y" scrollbarSize={6} py="sm" px={mini ? "xs" : "sm"}>
        <Stack gap="md" align={align}>
          {groups.map((group) => (
            <Stack key={group.label ?? "main"} gap={4} align={align}>
              {group.label && !mini && (
                <Text size="xs" fw={600} c="dimmed" px="sm">
                  {group.label}
                </Text>
              )}
              {group.items.map((item) => (
                <NavItem key={item.to} item={item} mini={mini} onNavigate={onClose} />
              ))}
            </Stack>
          ))}
        </Stack>
      </AppShell.Section>

      <AppShell.Section p="sm" className={classes.footer}>
        <Stack align={align}>
          <UserMenu mini={mini} onNavigate={onClose} />
        </Stack>
      </AppShell.Section>
    </AppShell.Navbar>
  );
}
