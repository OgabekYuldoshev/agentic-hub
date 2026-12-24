import { Link, useMatch } from "react-router";
import { ActionIcon, NavLink, Tooltip } from "@mantine/core";

import type { NavigationItem } from "../config/navigation.ts";
import classes from "./app-navbar.module.scss";

export function NavItem({ item, mini, onNavigate }: { item: NavigationItem; mini: boolean; onNavigate: () => void }) {
  const { label, to, icon: ItemIcon } = item;
  // Nested pages keep their section highlighted
  const active = Boolean(useMatch({ path: to, end: to === "/" }));
  const ariaCurrent = active ? "page" : undefined;

  if (mini) {
    return (
      <Tooltip label={label} position="right">
        <ActionIcon
          component={Link}
          to={to}
          size={40}
          variant={active ? "light" : "subtle"}
          color={active ? undefined : "gray"}
          aria-label={label}
          aria-current={ariaCurrent}
          onClick={onNavigate}
        >
          <ItemIcon size={20} />
        </ActionIcon>
      </Tooltip>
    );
  }

  return (
    <NavLink
      component={Link}
      to={to}
      label={label}
      leftSection={<ItemIcon size={20} />}
      active={active}
      aria-current={ariaCurrent}
      onClick={onNavigate}
      className={classes.link}
    />
  );
}
