import { useNavigate } from "react-router";
import { Button, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { AgentLinks } from "@/features/agent-manage";
import { IntegrationActionsMenu, IntegrationForm } from "@/features/integration-manage";

import { AiActiveBadge } from "@/entities/ai-model";
import type { IntegrationSummary } from "@/entities/integration";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { integrationPath } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { PageHeader } from "@/shared/ui/page-header";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { DocsButton } from "./docs-button.tsx";

const COLUMNS: DataTableColumn<IntegrationSummary>[] = [
  {
    key: "name",
    header: "Tizim",
    render: ({ name, description }) => (
      <Stack gap={0}>
        <Text size="sm" fw={500}>
          {name}
        </Text>
        {description && (
          <Text size="xs" c="dimmed" lineClamp={2}>
            {description}
          </Text>
        )}
      </Stack>
    )
  },
  {
    key: "agents",
    header: "Agentlar",
    interactive: true,
    render: ({ agents }) => <AgentLinks agents={agents} />
  },
  {
    key: "keys",
    header: "Kalitlar",
    width: 110,
    render: ({ keyCount }) => (
      <Text size="sm" c={keyCount === 0 ? "orange" : undefined}>
        {keyCount === 0 ? "Kalit yo'q" : `${keyCount} ta`}
      </Text>
    )
  },
  {
    key: "lastUsedAt",
    header: "Oxirgi murojaat",
    width: 160,
    render: ({ lastUsedAt }) => (
      <Text size="sm" c={lastUsedAt ? undefined : "dimmed"}>
        {lastUsedAt ? dayjs(lastUsedAt).format("DD.MM.YYYY HH:mm") : "Bo'lmagan"}
      </Text>
    )
  },
  { key: "isActive", header: "Holati", width: 110, render: ({ isActive }) => <AiActiveBadge isActive={isActive} /> }
];

/** The systems that ask agents. */
export function IntegrationsPage() {
  useDocumentTitle("Integratsiyalar");
  const navigate = useNavigate();
  const canManage = useCan()("INTEGRATION_MANAGE");
  const { data, isPending, error } = useQuery(trpc.integrations.list.queryOptions());
  const { drawer, open, close } = useDrawerState(["create"]);

  const columns: DataTableColumn<IntegrationSummary>[] = canManage
    ? [
        ...COLUMNS,
        {
          key: "actions",
          header: "",
          width: 48,
          align: "right",
          interactive: true,
          render: (integration) => <IntegrationActionsMenu integration={integration} />
        }
      ]
    : COLUMNS;

  return (
    <Stack gap="md">
      <PageHeader
        title="Integratsiyalar"
        description="API orqali agentlardan foydalanadigan tizimlar"
        actions={
          <>
            <DocsButton />
            {canManage && (
              <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
                Integratsiya qo'shish
              </Button>
            )}
          </>
        }
      />
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data}
        getRowKey={({ id }) => id}
        loading={isPending}
        onRowClick={({ id }) => void navigate(integrationPath(id))}
        empty="Hali integratsiya yo'q"
      />
      <SideDrawer opened={canManage && drawer === "create"} onClose={close} title="Yangi integratsiya">
        {drawer === "create" && (
          <IntegrationForm onDone={close} onCreated={({ id }) => void navigate(integrationPath(id))} />
        )}
      </SideDrawer>
    </Stack>
  );
}
