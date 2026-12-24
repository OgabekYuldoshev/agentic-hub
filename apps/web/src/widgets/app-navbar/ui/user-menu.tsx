import { Link } from "react-router";
import { Menu, NavLink, UnstyledButton, useMatches } from "@mantine/core";
import { CaretRightIcon, CaretUpIcon, SignOutIcon, UserIcon } from "@phosphor-icons/react";

import { useLogout } from "@/features/auth";

import { useSessionUser } from "@/entities/session";
import { UserAvatar } from "@/entities/user";

import { ROUTES } from "@/shared/config/routes.ts";

import classes from "./app-navbar.module.scss";

export function UserMenu({ mini, onNavigate }: { mini: boolean; onNavigate: () => void }) {
  const user = useSessionUser();
  const { mutate: logout, isPending } = useLogout();
  // Opens beside the navbar; on a phone the navbar fills the screen, so there it opens above
  const beside = useMatches({ base: false, sm: true });
  const CaretIcon = beside ? CaretRightIcon : CaretUpIcon;
  const avatar = <UserAvatar user={user} />;

  return (
    <Menu position={beside ? "right-end" : "top"} width={beside ? 240 : "target"}>
      <Menu.Target>
        {mini ? (
          <UnstyledButton aria-label="Foydalanuvchi menyusi">{avatar}</UnstyledButton>
        ) : (
          <NavLink
            component="button"
            aria-label="Foydalanuvchi menyusi"
            label={user.fullName}
            description={user.username}
            leftSection={avatar}
            rightSection={<CaretIcon size={16} />}
            noWrap
            className={classes.link}
          />
        )}
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{user.email ?? user.username}</Menu.Label>
        <Menu.Item component={Link} to={ROUTES.profile} leftSection={<UserIcon />} onClick={onNavigate}>
          Profil
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<SignOutIcon />} disabled={isPending} onClick={() => logout()}>
          Chiqish
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
