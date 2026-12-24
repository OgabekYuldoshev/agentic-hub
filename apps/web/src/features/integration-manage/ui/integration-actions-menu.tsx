import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { DotsThreeVerticalIcon, TrashIcon } from "@phosphor-icons/react";

import { useDeleteIntegration } from "../model/integration-mutations.ts";

interface IntegrationActionsMenuProps {
  integration: { id: string; name: string };
}

export function IntegrationActionsMenu({ integration: { id, name } }: IntegrationActionsMenuProps) {
  const { mutate: remove } = useDeleteIntegration();

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Integratsiyani o'chirish",
      children: (
        <Text size="sm">
          "{name}", uning kalitlari va hisoboti butunlay o'chiriladi, tizim agentlardan foydalana olmay qoladi.
          Vaqtincha to'xtatish uchun uni nofaol qiling.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id })
    });

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${name}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item color="red" leftSection={<TrashIcon />} onClick={confirmDelete}>
          O'chirish
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
