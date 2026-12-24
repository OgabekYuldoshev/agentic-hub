import { useNavigate } from "react-router";
import { Button, Group, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { ToolServerActionsMenu, ToolServerForm, useSyncToolServer } from "@/features/tool-manage";

import { AiActiveBadge, AiLocationBadge } from "@/entities/ai-model";
import { InternalOnlyBadge } from "@/entities/knowledge";
import { useCan } from "@/entities/session";
import { TOOL_SERVER_KIND_LABELS, type ToolServer } from "@/entities/tool";

import { trpc } from "@/shared/api";
import { toolServerPath } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { PageHeader } from "@/shared/ui/page-header";
import { SideDrawer } from "@/shared/ui/side-drawer";

const COLUMNS: DataTableColumn<ToolServer>[] = [
  {
    key: "name",
    header: "Tizim",
    render: (server) => (
      <Stack gap={0}>
        <Text size="sm" fw={500}>
          {server.name}
        </Text>
        <Text size="xs" c="dimmed" lineClamp={2}>
          {server.description ?? server.baseUrls.join(", ")}
        </Text>
      </Stack>
    )
  },
  {
    key: "kind",
    header: "Turi",
    width: 120,
    render: ({ kind }) => <Text size="sm">{TOOL_SERVER_KIND_LABELS[kind]}</Text>
  },
  {
    key: "tools",
    header: "Toollar",
    width: 150,
    render: ({ toolCount, readableCount }) => (
      <Stack gap={0}>
        <Text size="sm">{toolCount} ta</Text>
        {readableCount < toolCount && (
          <Text size="xs" c="dimmed">
            {readableCount} tasi ochiq
          </Text>
        )}
      </Stack>
    )
  },
  {
    key: "location",
    header: "Joylashuvi",
    width: 190,
    render: ({ isExternal, internalOnly }) => (
      <Group gap={4}>{internalOnly ? <InternalOnlyBadge /> : <AiLocationBadge isExternal={isExternal} />}</Group>
    )
  },
  {
    key: "agents",
    header: "Agentlar",
    render: ({ agents }) => (
      <Text size="sm" c={agents.length > 0 ? undefined : "dimmed"} lineClamp={2}>
        {agents.map(({ name }) => name).join(", ") || "Ulanmagan"}
      </Text>
    )
  },
  { key: "isActive", header: "Holati", width: 110, render: ({ isActive }) => <AiActiveBadge isActive={isActive} /> }
];

/** The systems agents may ask. */
export function ToolServersPage() {
  useDocumentTitle("Toollar");
  const navigate = useNavigate();
  const canManage = useCan()("TOOL_MANAGE");
  const { data, isPending, error } = useQuery(trpc.tools.servers.list.queryOptions());
  const { mutate: sync } = useSyncToolServer();
  const { drawer, id, open, close } = useDrawerState(["create", "edit"]);
  const chosen = data?.find((server) => server.id === id);

  const columns: DataTableColumn<ToolServer>[] = canManage
    ? [
        ...COLUMNS,
        {
          key: "actions",
          header: "",
          width: 48,
          align: "right",
          interactive: true,
          render: (server) => <ToolServerActionsMenu server={server} onEdit={() => open("edit", server.id)} />
        }
      ]
    : COLUMNS;

  return (
    <Stack gap="md">
      <PageHeader
        title="Toollar"
        description="Agentlar javob berishda ma'lumot so'raydigan tizimlar"
        actions={
          canManage && (
            <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
              Tizim qo'shish
            </Button>
          )
        }
      />
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data}
        getRowKey={(server) => server.id}
        loading={isPending}
        onRowClick={(server) => void navigate(toolServerPath(server.id))}
        empty="Hali tizim ulanmagan"
      />
      <SideDrawer
        opened={canManage && (drawer === "create" || (drawer === "edit" && chosen !== undefined))}
        onClose={close}
        title={drawer === "edit" ? "Tizimni tahrirlash" : "Yangi tizim"}
      >
        {drawer === "create" && (
          <ToolServerForm
            onDone={close}
            onCreated={(created) => {
              // Its list of tools comes from the server itself, so it is asked for at once
              if (created.kind === "mcp") sync({ id: created.id });
              void navigate(toolServerPath(created.id));
            }}
          />
        )}
        {drawer === "edit" && chosen && <ToolServerForm key={chosen.id} server={chosen} onDone={close} />}
      </SideDrawer>
    </Stack>
  );
}
