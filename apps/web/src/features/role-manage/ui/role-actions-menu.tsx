import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { CopyIcon, DotsThreeVerticalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";

import type { Role } from "@/entities/role";
import { useCan } from "@/entities/session";

import { useDeleteRole } from "../model/role-mutations.ts";

interface RoleActionsMenuProps {
  role: Role;
  onEdit: (role: Role) => void;
  onClone: (role: Role) => void;
}

export function RoleActionsMenu({ role, onEdit, onClone }: RoleActionsMenuProps) {
  const can = useCan();
  const canEdit = can({ anyOf: ["ROLE_UPDATE", "ROLE_ASSIGN_PERMISSIONS"] });
  const canClone = can("ROLE_CREATE");
  const canDelete = can("ROLE_DELETE") && !role.isSystem;
  const { mutate: remove } = useDeleteRole(role);

  if (!canEdit && !canClone && !canDelete) return null;

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Rolni o'chirish",
      children: (
        <Text size="sm">
          "{role.name}" ({role.code}) roli o'chiriladi. Rol foydalanuvchilarga biriktirilgan bo'lsa, o'chirib bo'lmaydi.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: role.id })
    });

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${role.name}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {canEdit && (
          <Menu.Item leftSection={<PencilSimpleIcon />} onClick={() => onEdit(role)}>
            Tahrirlash
          </Menu.Item>
        )}
        {canClone && (
          <Menu.Item leftSection={<CopyIcon />} onClick={() => onClone(role)}>
            Nusxalash
          </Menu.Item>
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
