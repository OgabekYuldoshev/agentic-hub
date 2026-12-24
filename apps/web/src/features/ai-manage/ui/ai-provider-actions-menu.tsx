import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { DotsThreeVerticalIcon, PencilSimpleIcon, PlugsConnectedIcon, TrashIcon } from "@phosphor-icons/react";

import type { AiProvider } from "@/entities/ai-model";

import { useCheckAiProvider, useDeleteAiProvider } from "../model/ai-mutations.ts";

interface AiProviderActionsMenuProps {
  provider: AiProvider;
  onEdit: (provider: AiProvider) => void;
}

export function AiProviderActionsMenu({ provider, onEdit }: AiProviderActionsMenuProps) {
  const { mutate: check, isPending: checking } = useCheckAiProvider();
  const { mutate: remove } = useDeleteAiProvider();

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Ulanishni o'chirish",
      children: <Text size="sm">"{provider.name}" ulanishi va uning API kaliti o'chiriladi.</Text>,
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: provider.id })
    });

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" loading={checking} aria-label={`Amallar: ${provider.name}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<PlugsConnectedIcon />} onClick={() => check(provider.id)}>
          Tekshirish
        </Menu.Item>
        <Menu.Item leftSection={<PencilSimpleIcon />} onClick={() => onEdit(provider)}>
          Tahrirlash
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<TrashIcon />} disabled={provider.modelCount > 0} onClick={confirmDelete}>
          O'chirish
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
