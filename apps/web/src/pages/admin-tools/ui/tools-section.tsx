import { useState } from "react";
import type { ToolAccess } from "@agentic-hub/contracts";
import { ActionIcon, Badge, Button, Group, Stack, Text, Tooltip } from "@mantine/core";
import { PlayIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AgentLinks } from "@/features/agent-manage";
import { ToolActionsMenu, ToolForm, ToolRunForm, useSetToolAccess, useSetToolPersonal } from "@/features/tool-manage";

import { type Tool, ToolAccessBadge, type ToolServer } from "@/entities/tool";

import { trpc } from "@/shared/api";
import type { useDrawerState } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SearchInput } from "@/shared/ui/search-input";
import { SideDrawer } from "@/shared/ui/side-drawer";

const COLUMNS: DataTableColumn<Tool>[] = [
  {
    key: "title",
    header: "Tool",
    render: (tool) => (
      <Stack gap={0}>
        <Group gap="xs">
          <Text size="sm" fw={500}>
            {tool.title}
          </Text>
          {tool.isMissing && (
            <Tooltip label="Server bu toolni endi bermayapti. Agentlardan uzilsa, keyingi yangilashda o'chadi">
              <Badge variant="light" color="red">
                Serverda yo'q
              </Badge>
            </Tooltip>
          )}
        </Group>
        <Text size="xs" c="dimmed" ff="monospace" style={{ overflowWrap: "anywhere" }}>
          {tool.request ? `${tool.request.method} ${tool.request.url}` : tool.name}
        </Text>
        <Text size="xs" c="dimmed" lineClamp={2}>
          {tool.description}
        </Text>
      </Stack>
    )
  },
  { key: "access", header: "Ta'siri", width: 140, render: ({ access }) => <ToolAccessBadge access={access} /> },
  {
    key: "personal",
    header: (
      <Tooltip
        multiline
        w={280}
        label="Shaxsiy: javob kalit egasiga yoki foydalanuvchiga tegishli, API orqali yopiq. Umumiy: hamma uchun bir xil"
      >
        <span>Javobi</span>
      </Tooltip>
    ),
    width: 110,
    render: ({ isPersonal }) => (
      <Badge variant="light" color={isPersonal ? "orange" : "gray"}>
        {isPersonal ? "Shaxsiy" : "Umumiy"}
      </Badge>
    )
  },
  {
    key: "agents",
    header: "Agentlar",
    width: 220,
    interactive: true,
    render: ({ agents }) => <AgentLinks agents={agents} />
  }
];

interface ToolsSectionProps {
  server: ToolServer;
  canManage: boolean;
  drawer: ReturnType<typeof useDrawerState<"edit" | "tool" | "run">>;
}

export function ToolsSection({ server, canManage, drawer: { drawer, id, open, close } }: ToolsSectionProps) {
  const { data, isPending, error } = useQuery(trpc.tools.list.queryOptions({ serverId: server.id }));
  const { mutate: setAccess, isPending: saving } = useSetToolAccess();
  const { mutate: setPersonal, isPending: marking } = useSetToolPersonal();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const chosen = data?.find((tool) => tool.id === id);
  const query = search.trim().toLowerCase();
  const rows = data?.filter(({ title, name, description }) =>
    `${title} ${name} ${description}`.toLowerCase().includes(query)
  );

  const unselect = { onSuccess: () => setSelected(new Set<string>()) };
  const mark = (access: ToolAccess) => setAccess({ ids: [...selected], access }, unselect);
  const markPersonal = (isPersonal: boolean) => setPersonal({ ids: [...selected], isPersonal }, unselect);

  const columns: DataTableColumn<Tool>[] = canManage
    ? [
        ...COLUMNS,
        {
          key: "actions",
          header: "",
          width: 88,
          align: "right",
          interactive: true,
          render: (tool) => (
            <Group gap={4} wrap="nowrap" justify="flex-end">
              <Tooltip label="Sinash">
                <ActionIcon variant="light" aria-label={`Sinash: ${tool.title}`} onClick={() => open("run", tool.id)}>
                  <PlayIcon size={16} />
                </ActionIcon>
              </Tooltip>
              <ToolActionsMenu tool={tool} onEdit={() => open("tool", tool.id)} />
            </Group>
          )
        }
      ]
    : COLUMNS;

  return (
    <>
      {(data?.length ?? 0) > 0 && (
        <SearchInput
          value={search}
          onChange={(value) => setSearch(value ?? "")}
          placeholder="Tool nomi yoki tavsifi"
          w={{ base: "100%", sm: 260 }}
          aria-label="Qidirish"
        />
      )}
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={(tool) => tool.id}
        loading={isPending}
        empty={query ? "Tool topilmadi" : "Hali tool yo'q"}
        // Marking many at once is for the lists that come from a server
        selection={
          canManage && server.kind === "mcp"
            ? {
                selected,
                onChange: setSelected,
                actions: (
                  <Group gap="xs">
                    <Button size="compact-sm" variant="light" loading={saving} onClick={() => mark("READ")}>
                      O'qiydi
                    </Button>
                    <Button
                      size="compact-sm"
                      variant="light"
                      color="orange"
                      loading={saving}
                      onClick={() => mark("WRITE")}
                    >
                      O'zgartiradi
                    </Button>
                    <Button
                      size="compact-sm"
                      variant="light"
                      color="gray"
                      loading={marking}
                      onClick={() => markPersonal(false)}
                    >
                      Umumiy
                    </Button>
                    <Button
                      size="compact-sm"
                      variant="light"
                      color="orange"
                      loading={marking}
                      onClick={() => markPersonal(true)}
                    >
                      Shaxsiy
                    </Button>
                  </Group>
                )
              }
            : undefined
        }
      />
      <SideDrawer
        opened={canManage && drawer === "tool" && (id === null || chosen !== undefined)}
        onClose={close}
        title={id ? "Toolni tahrirlash" : "Yangi tool"}
      >
        {drawer === "tool" && (
          <ToolForm
            key={chosen?.id}
            serverId={server.id}
            baseUrls={server.baseUrls}
            tool={id ? chosen : undefined}
            onDone={close}
          />
        )}
      </SideDrawer>
      <SideDrawer
        opened={canManage && drawer === "run" && chosen !== undefined}
        onClose={close}
        title={`Sinash: ${chosen?.title ?? ""}`}
      >
        {drawer === "run" && chosen && <ToolRunForm key={chosen.id} tool={chosen} />}
      </SideDrawer>
    </>
  );
}
