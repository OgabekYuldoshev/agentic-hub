import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { DotsThreeVerticalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";

import type { ToolServer } from "@/entities/tool";

import { useDeleteToolServer } from "../model/tool-mutations.ts";

export function ToolServerActionsMenu({ server, onEdit }: { server: ToolServer; onEdit: () => void }) {
  const { mutate: remove } = useDeleteToolServer();

  const confirmDelete = () => {
    const title = "Tizimni o'chirish";
    if (server.agents.length > 0) {
      modals.open({
        title,
        children: (
          <Text size="sm">
            Bu tizim toollaridan foydalanayotgan agentlar bor: {server.agents.map(({ name }) => name).join(", ")}. Avval
            ularni agentlarning "Toollar" bo'limidan olib tashlang.
          </Text>
        )
      });
      return;
    }
    modals.openConfirmModal({
      title,
      children: (
        <Text size="sm">
          "{server.name}", uning kaliti {server.toolCount > 0 && `va ${server.toolCount} ta tooli `}butunlay
          o'chiriladi.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: server.id })
    });
  };

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${server.name}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<PencilSimpleIcon />} onClick={onEdit}>
          Tahrirlash
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<TrashIcon />} onClick={confirmDelete}>
          O'chirish
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
