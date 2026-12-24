import { ActionIcon, AppShell, Burger, Group, Tooltip } from "@mantine/core";
import { SidebarSimpleIcon } from "@phosphor-icons/react";

import { ColorSchemeToggle } from "@/shared/ui/color-scheme-toggle";
import { Logo } from "@/shared/ui/logo";

interface AppHeaderProps {
  navbarOpened: boolean;
  onToggleNavbar: () => void;
  navbarMini: boolean;
  onToggleMini: () => void;
}

export function AppHeader({ navbarOpened, onToggleNavbar, navbarMini, onToggleMini }: AppHeaderProps) {
  const miniLabel = navbarMini ? "Menyuni yoyish" : "Menyuni yig'ish";

  return (
    <AppShell.Header px="md">
      <Group h="100%" justify="space-between" wrap="nowrap">
        <Group gap="sm" wrap="nowrap">
          {/* Phones: drawer toggle and logo, since the navbar is hidden */}
          <Burger
            opened={navbarOpened}
            onClick={onToggleNavbar}
            hiddenFrom="sm"
            size="sm"
            aria-label="Menyuni ochish"
          />
          <Group hiddenFrom="sm">
            <Logo />
          </Group>
          <Tooltip label={miniLabel}>
            <ActionIcon color="gray" size="lg" visibleFrom="sm" aria-label={miniLabel} onClick={onToggleMini}>
              <SidebarSimpleIcon size={20} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <ColorSchemeToggle />
      </Group>
    </AppShell.Header>
  );
}
