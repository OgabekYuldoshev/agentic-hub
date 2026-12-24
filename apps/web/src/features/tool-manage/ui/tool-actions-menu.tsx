import { ActionIcon, Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  DotsThreeVerticalIcon,
  EyeIcon,
  PencilSimpleIcon,
  PencilSimpleSlashIcon,
  TrashIcon,
  UserIcon,
  UsersIcon
} from "@phosphor-icons/react";

import type { Tool } from "@/entities/tool";

import { useDeleteTool, useSetToolAccess, useSetToolPersonal } from "../model/tool-mutations.ts";

/** A tool of a REST API is edited whole; of an MCP server's only the mark is ours. */
export function ToolActionsMenu({ tool, onEdit }: { tool: Tool; onEdit: () => void }) {
  const { mutate: remove } = useDeleteTool();
  const { mutate: setAccess } = useSetToolAccess();
  const { mutate: setPersonal } = useSetToolPersonal();
  const inUse = tool.agents.length > 0;

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Toolni o'chirish",
      children: <Text size="sm">"{tool.title}" butunlay o'chiriladi.</Text>,
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: tool.id })
    });

  return (
    <Menu position="bottom-end" width={240}>
      <Menu.Target>
        <ActionIcon color="gray" aria-label={`Amallar: ${tool.title}`}>
          <DotsThreeVerticalIcon size={20} weight="bold" />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item
          leftSection={tool.isPersonal ? <UsersIcon /> : <UserIcon />}
          onClick={() => setPersonal({ ids: [tool.id], isPersonal: !tool.isPersonal })}
        >
          {tool.isPersonal ? '"Umumiy" deb belgilash' : '"Shaxsiy" deb belgilash'}
        </Menu.Item>
        {tool.request ? (
          <>
            <Menu.Item leftSection={<PencilSimpleIcon />} onClick={onEdit}>
              Tahrirlash
            </Menu.Item>
            <Menu.Divider />
            <Menu.Item color="red" leftSection={<TrashIcon />} disabled={inUse} onClick={confirmDelete}>
              O'chirish
            </Menu.Item>
          </>
        ) : (
          <>
            {tool.access === "WRITE" && (
              <Menu.Item leftSection={<EyeIcon />} onClick={() => setAccess({ ids: [tool.id], access: "READ" })}>
                "O'qiydi" deb belgilash
              </Menu.Item>
            )}
            {tool.access === "READ" && (
              <Menu.Item
                leftSection={<PencilSimpleSlashIcon />}
                disabled={inUse}
                onClick={() => setAccess({ ids: [tool.id], access: "WRITE" })}
              >
                "O'zgartiradi" deb belgilash
              </Menu.Item>
            )}
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}
