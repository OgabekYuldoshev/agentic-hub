import { Outlet } from "react-router";
import { AppShell, useMantineTheme } from "@mantine/core";
import { useDisclosure, useLocalStorage, useMediaQuery } from "@mantine/hooks";

import { NoRolePage } from "@/pages/no-role";

import { AppHeader } from "@/widgets/app-header";
import { AppNavbar } from "@/widgets/app-navbar";

import { useSessionUser } from "@/entities/session";

import { HEADER_HEIGHT, NAVBAR_WIDTH } from "@/shared/config/layout.ts";

import { APP_BACKGROUND } from "../styles/theme.ts";

export function DashboardLayout() {
  const theme = useMantineTheme();
  const user = useSessionUser();
  const isDesktop = useMediaQuery(`(min-width: ${theme.breakpoints.sm})`, true, { getInitialValueInEffect: false });
  const [mobileOpened, { toggle: toggleMobile, close: closeMobile }] = useDisclosure();
  const [collapsed, setCollapsed] = useLocalStorage({
    key: "agentic-hub:navbar-collapsed",
    defaultValue: false,
    getInitialValueInEffect: false
  });
  // Phones always use the full drawer; icon-only mode is a desktop preference
  const mini = isDesktop && collapsed;

  if (user.roles.length === 0) return <NoRolePage />;

  return (
    <AppShell
      // "alt": the navbar spans the full height, the header sits next to it
      layout="alt"
      header={{ height: HEADER_HEIGHT }}
      navbar={{
        width: mini ? NAVBAR_WIDTH.mini : NAVBAR_WIDTH.expanded,
        breakpoint: "sm",
        collapsed: { mobile: !mobileOpened }
      }}
      padding={{ base: "md", sm: "lg" }}
    >
      <AppHeader
        navbarOpened={mobileOpened}
        onToggleNavbar={toggleMobile}
        navbarMini={mini}
        onToggleMini={() => setCollapsed((value) => !value)}
      />
      <AppNavbar mini={mini} onClose={closeMobile} />
      <AppShell.Main bg={APP_BACKGROUND}>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
