import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { DotsThreeVerticalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";

import type { AgentSummary } from "@/entities/agent";

import { useDeleteAgent } from "../model/agent-mutations.ts";

interface AgentActionsMenuProps {
  agent: AgentSummary;
  onEdit: (agent: AgentSummary) => void;
}

export function AgentActionsMenu({ agent, onEdit }: AgentActionsMenuProps) {
  const { mutate: remove } = useDeleteAgent();

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Agentni o'chirish",
      children: (
        <Text size="sm">
          "{agent.name}" va uning ko'rsatmalari tarixi butunlay o'chiriladi. Vaqtincha to'xtatish uchun holatini
          "O'chiq" qiling.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: agent.id })
    });

  return (
    <Menu position="bottom-end" width={200}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${agent.name}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item leftSection={<PencilSimpleIcon />} onClick={() => onEdit(agent)}>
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
