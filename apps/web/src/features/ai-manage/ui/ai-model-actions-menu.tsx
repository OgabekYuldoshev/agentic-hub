import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { ChatCircleTextIcon, DotsThreeVerticalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";

import type { AiModel } from "@/entities/ai-model";

import { useDeleteAiModel } from "../model/ai-mutations.ts";

interface AiModelActionsMenuProps {
  model: AiModel;
  onEdit: (model: AiModel) => void;
  onTry: (model: AiModel) => void;
}

export function AiModelActionsMenu({ model, onEdit, onTry }: AiModelActionsMenuProps) {
  const { mutate: remove } = useDeleteAiModel();

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Modelni o'chirish",
      children: <Text size="sm">"{model.name}" ro'yxatdan o'chiriladi. Serverdagi modelning o'zi qoladi.</Text>,
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: model.id })
    });

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${model.name}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={<ChatCircleTextIcon />}
          disabled={!model.isActive || !model.provider.isActive}
          onClick={() => onTry(model)}
        >
          Sinash
        </Menu.Item>
        <Menu.Item leftSection={<PencilSimpleIcon />} onClick={() => onEdit(model)}>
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
