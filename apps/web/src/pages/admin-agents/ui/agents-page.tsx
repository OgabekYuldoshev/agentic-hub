import { useNavigate } from "react-router";
import { AGENT_STATUSES, AGENT_USAGE_DAYS } from "@agentic-hub/contracts";
import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { AgentActionsMenu, AgentForm } from "@/features/agent-manage";

import { AGENT_STATUS_LABELS, AgentStatusBadge, type AgentSummary } from "@/entities/agent";
import { AiLocationBadge } from "@/entities/ai-model";
import { formatCount } from "@/entities/integration";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { agentPath } from "@/shared/config/routes.ts";
import { listQueryOptions, useDocumentTitle, useDrawerState, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchInput } from "@/shared/ui/search-input";
import { SideDrawer } from "@/shared/ui/side-drawer";

const STATUS_OPTIONS = AGENT_STATUSES.map((value) => ({ value, label: AGENT_STATUS_LABELS[value] }));

export function AgentsPage() {
  useDocumentTitle("Agentlar");
  const navigate = useNavigate();
  const canManage = useCan()("AGENT_MANAGE");
  const list = useListSearch(["name", "status", "updatedAt"]);
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(AGENT_STATUSES));
  const { data, isPending, isFetching, error } = useQuery(
    trpc.agents.list.queryOptions({ ...list.params, status: status ?? undefined }, listQueryOptions)
  );
  const usage = useQuery(trpc.agents.usage.queryOptions());
  const { drawer, id, open, close } = useDrawerState(["create", "edit"]);
  const chosen = data?.items.find((agent) => agent.id === id);

  const columns: DataTableColumn<AgentSummary>[] = [
    {
      key: "name",
      header: "Agent",
      sortKey: "name",
      render: (agent) => (
        <Stack gap={0}>
          <Text size="sm" fw={500}>
            {agent.name}
          </Text>
          {agent.description && (
            <Text size="xs" c="dimmed" lineClamp={2}>
              {agent.description}
            </Text>
          )}
        </Stack>
      )
    },
    {
      key: "model",
      header: "Model",
      render: (agent) => (
        <Stack gap={0}>
          <Group gap="xs" wrap="nowrap">
            <Text size="sm">{agent.model.name}</Text>
            <AiLocationBadge isExternal={agent.model.isExternal} />
          </Group>
          {!agent.model.isActive && (
            <Text size="xs" c="red">
              Model o'chirib qo'yilgan
            </Text>
          )}
        </Stack>
      )
    },
    {
      key: "requests",
      header: `So'rovlar, ${AGENT_USAGE_DAYS} kun`,
      width: 150,
      align: "right",
      render: (agent) => {
        // Not known is not the same as none
        if (!usage.data) return "–";
        const own = usage.data.find(({ agentId }) => agentId === agent.id);
        return (
          <Stack gap={0}>
            <Text size="sm">{formatCount(own?.requests ?? 0)}</Text>
            {own !== undefined && own.running > 0 && (
              <Text size="xs" c="dimmed">
                hozir {own.running} ta
              </Text>
            )}
          </Stack>
        );
      }
    },
    {
      key: "status",
      header: "Holat",
      sortKey: "status",
      width: 130,
      render: (agent) => <AgentStatusBadge status={agent.status} />
    },
    {
      key: "updatedAt",
      header: "Yangilangan",
      sortKey: "updatedAt",
      width: 140,
      render: (agent) => (
        <Text size="sm" c="dimmed">
          {dayjs(agent.updatedAt).format("DD.MM.YYYY")}
        </Text>
      )
    }
  ];
  if (canManage) {
    columns.push({
      key: "actions",
      header: "",
      width: 48,
      align: "right",
      interactive: true,
      render: (agent) => <AgentActionsMenu agent={agent} onEdit={() => open("edit", agent.id)} />
    });
  }

  return (
    <Stack gap="md">
      <PageHeader
        title="Agentlar"
        description="Har biri o'z sohasidagi savollarga javob beradigan yordamchilar"
        actions={
          canManage && (
            <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
              Qo'shish
            </Button>
          )
        }
      />
      <Group gap="sm">
        <SearchInput
          value={list.state.search}
          onChange={list.setSearch}
          placeholder="Nom yoki tavsif"
          w={{ base: "100%", sm: 260 }}
          aria-label="Qidirish"
        />
        <Select
          placeholder="Barcha holatlar"
          data={STATUS_OPTIONS}
          value={status}
          onChange={(value) => {
            void setStatus(value);
            list.resetPage();
          }}
          clearable
          w={{ base: "100%", sm: 180 }}
          aria-label="Holat"
        />
      </Group>
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data?.items}
        getRowKey={(agent) => agent.id}
        loading={isPending}
        fetching={isFetching && !isPending}
        sort={list.state.sort}
        onSortChange={list.setSort}
        onRowClick={(agent) => void navigate(agentPath(agent.id))}
        empty="Agent topilmadi"
        pagination={
          data && {
            page: data.page,
            size: data.size,
            totalElements: data.total,
            totalPages: Math.ceil(data.total / data.size),
            onPageChange: list.setPage,
            onSizeChange: list.setSize
          }
        }
      />
      <SideDrawer
        opened={canManage && (drawer === "create" || (drawer === "edit" && chosen !== undefined))}
        onClose={close}
        title={drawer === "edit" ? "Agentni tahrirlash" : "Yangi agent"}
      >
        {/* Its instructions come next, so a new agent opens at once */}
        {drawer === "create" && <AgentForm onDone={close} onCreated={(created) => void navigate(agentPath(created))} />}
        {drawer === "edit" && chosen && <AgentForm key={chosen.id} agent={chosen} onDone={close} />}
      </SideDrawer>
    </Stack>
  );
}
