import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { DotsThreeVerticalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";

import type { KnowledgeBase } from "@/entities/knowledge";

import { useDeleteKnowledgeBase } from "../model/knowledge-mutations.ts";

interface KnowledgeBaseActionsMenuProps {
  base: KnowledgeBase;
  onEdit: () => void;
}

export function KnowledgeBaseActionsMenu({ base, onEdit }: KnowledgeBaseActionsMenuProps) {
  const { mutate: remove } = useDeleteKnowledgeBase();
  const total = Object.values(base.documents).reduce((sum, count) => sum + count, 0);

  const confirmDelete = () => {
    const title = "Bilim bazasini o'chirish";
    if (base.agents.length > 0) {
      modals.open({
        title,
        children: (
          <Text size="sm">
            Bu bazadan foydalanayotgan agentlar bor: {base.agents.map(({ name }) => name).join(", ")}. Avval uni
            ularning "Bilim bazasi" bo'limidan olib tashlang.
          </Text>
        )
      });
      return;
    }
    modals.openConfirmModal({
      title,
      children: (
        <Text size="sm">
          "{base.name}" {total > 0 && `va undagi ${total} ta hujjat `}butunlay o'chiriladi.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: base.id })
    });
  };

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${base.name}`}>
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
