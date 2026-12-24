import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  DotsThreeVerticalIcon,
  KeyIcon,
  LockKeyIcon,
  LockKeyOpenIcon,
  PencilSimpleIcon,
  TrashIcon
} from "@phosphor-icons/react";

import { useCan, useSessionUser } from "@/entities/session";
import type { User } from "@/entities/user";

import { useDeleteUser, useSetUserBlocked } from "../model/user-mutations.ts";

interface UserActionsMenuProps {
  user: User;
  onEdit: (user: User) => void;
  onResetPassword: (user: User) => void;
}

/** Row actions the current user may perform; nothing is rendered when there are none. */
export function UserActionsMenu({ user, onEdit, onResetPassword }: UserActionsMenuProps) {
  const can = useCan();
  const isSelf = useSessionUser().id === user.id;
  const { mutate: setBlocked } = useSetUserBlocked(user);
  const { mutate: remove } = useDeleteUser(user);
  const canEdit = can({ anyOf: ["USER_UPDATE", "ROLE_USER_MANAGE"] });
  // One's own password is on the profile page; nobody locks themselves out
  const canUpdate = can("USER_UPDATE") && !isSelf;
  const canDelete = can("USER_DELETE") && !isSelf;
  const blocking = user.status === "ACTIVE";

  if (!canEdit && !canUpdate && !canDelete) return null;

  const confirmBlock = () =>
    modals.openConfirmModal({
      title: blocking ? "Foydalanuvchini bloklash" : "Blokdan chiqarish",
      children: (
        <Text size="sm">
          {blocking
            ? `${user.fullName} tizimga kira olmaydi va uning barcha sessiyalari darhol yopiladi.`
            : `${user.fullName} yana tizimga kira oladi.`}
        </Text>
      ),
      labels: { confirm: blocking ? "Bloklash" : "Blokdan chiqarish", cancel: "Bekor qilish" },
      confirmProps: { color: blocking ? "red" : undefined },
      onConfirm: () => setBlocked({ id: user.id, blocked: blocking })
    });

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Foydalanuvchini o'chirish",
      children: (
        <Text size="sm">
          {user.fullName} (@{user.username}) o'chiriladi. Bu amalni ortga qaytarib bo'lmaydi; vaqtincha cheklash uchun
          bloklashdan foydalaning.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: user.id })
    });

  return (
    <Menu position="bottom-end" width={220}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${user.fullName}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {canEdit && (
          <Menu.Item leftSection={<PencilSimpleIcon />} onClick={() => onEdit(user)}>
            Tahrirlash
          </Menu.Item>
        )}
        {canUpdate && (
          <>
            <Menu.Item leftSection={<KeyIcon />} onClick={() => onResetPassword(user)}>
              Parolni tiklash
            </Menu.Item>
            <Menu.Item leftSection={blocking ? <LockKeyIcon /> : <LockKeyOpenIcon />} onClick={confirmBlock}>
              {blocking ? "Bloklash" : "Blokdan chiqarish"}
            </Menu.Item>
          </>
        )}
        {canDelete && (
          <>
            <Menu.Divider />
            <Menu.Item color="red" leftSection={<TrashIcon />} onClick={confirmDelete}>
              O'chirish
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}
