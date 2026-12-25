import { type ReactNode, useState } from "react";
import { AGENT_REQUEST_STATUSES, INTEGRATION_REPORT_DAYS } from "@adliya/contracts";
import { Group, SegmentedControl, Select, Stack, Text } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { type AgentRequest, REQUEST_STATUS_LABELS, RequestStatusBadge } from "@/entities/integration";

import { type ApiOutputs, trpc } from "@/shared/api";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { TabSection } from "./tab-section.tsx";

type AgentUsage = ApiOutputs["integrations"]["report"][number];

const DAYS_OPTIONS = INTEGRATION_REPORT_DAYS.map((days) => ({
  value: String(days),
  label: days === 1 ? "24 soat" : `${days} kun`
}));
const STATUS_OPTIONS = AGENT_REQUEST_STATUSES.map((value) => ({ value, label: REQUEST_STATUS_LABELS[value] }));

const number = (value: number | null) => (value === null ? "–" : value.toLocaleString("ru"));
const seconds = (ms: number | null) => (ms === null ? "–" : `${(ms / 1000).toFixed(1)} s`);

const USAGE_COLUMNS: DataTableColumn<AgentUsage>[] = [
  {
    key: "agent",
    header: "Agent",
    render: ({ agentName }) => (
      <Text size="sm" fw={500}>
        {agentName}
      </Text>
    )
  },
  { key: "requests", header: "So'rovlar", width: 110, align: "right", render: ({ requests }) => number(requests) },
  {
    key: "failed",
    header: "Xatolar",
    width: 100,
    align: "right",
    render: ({ failed }) => (
      <Text span size="sm" c={failed > 0 ? "red" : undefined}>
        {number(failed)}
      </Text>
    )
  },
  { key: "input", header: "Kirish token", width: 130, align: "right", render: (row) => number(row.inputTokens) },
  { key: "output", header: "Chiqish token", width: 130, align: "right", render: (row) => number(row.outputTokens) },
  { key: "average", header: "O'rtacha vaqt", width: 130, align: "right", render: (row) => seconds(row.averageMs) }
];

const REQUEST_COLUMNS: DataTableColumn<AgentRequest>[] = [
  {
    key: "createdAt",
    header: "Vaqti",
    width: 170,
    render: ({ createdAt }) => <Text size="sm">{dayjs(createdAt).format("DD.MM.YYYY HH:mm:ss")}</Text>
  },
  {
    key: "agent",
    header: "Agent",
    render: ({ agentName, id }) => (
      <Stack gap={0}>
        <Text size="sm">{agentName}</Text>
        <Text size="xs" c="dimmed" ff="monospace" style={{ overflowWrap: "anywhere" }}>
          {id}
        </Text>
      </Stack>
    )
  },
  {
    key: "status",
    header: "Natija",
    width: 240,
    render: ({ status, error }) => (
      <Stack gap={2} align="flex-start">
        <RequestStatusBadge status={status} />
        {error && (
          <Text size="xs" c="red" style={{ overflowWrap: "anywhere" }}>
            {error}
          </Text>
        )}
      </Stack>
    )
  },
  {
    key: "tokens",
    header: "Token",
    width: 130,
    align: "right",
    render: ({ inputTokens, outputTokens }) => `${number(inputTokens)} / ${number(outputTokens)}`
  },
  { key: "tools", header: "Toollar", width: 90, align: "right", render: ({ toolCalls }) => toolCalls },
  { key: "time", header: "Vaqt", width: 90, align: "right", render: ({ totalMs }) => seconds(totalMs) }
];

/** What the system has asked and what it cost. The texts themselves are not kept. */
export function ReportSection({ integrationId: id, tabs }: { integrationId: string; tabs: ReactNode }) {
  const [days, setDays] = useState<(typeof INTEGRATION_REPORT_DAYS)[number]>(7);
  const [status, setStatus] = useState<AgentRequest["status"] | null>(null);
  const [{ page, size }, setPage] = useState({ page: 1, size: 10 });
  const usage = useQuery(trpc.integrations.report.queryOptions({ id, days }, { placeholderData: keepPreviousData }));
  const requests = useQuery(
    trpc.integrations.requests.queryOptions(
      { id, page, size, status: status ?? undefined },
      { placeholderData: keepPreviousData }
    )
  );

  return (
    <TabSection
      tabs={tabs}
      description="Savol va javob matnlari saqlanmaydi"
      actions={
        <SegmentedControl
          size="xs"
          aria-label="Davr"
          data={DAYS_OPTIONS}
          value={String(days)}
          onChange={(value) => setDays(INTEGRATION_REPORT_DAYS.find((known) => String(known) === value) ?? 7)}
        />
      }
    >
      <FormErrorAlert error={usage.error ?? requests.error} />
      <DataTable
        columns={USAGE_COLUMNS}
        rows={usage.data}
        getRowKey={({ agentName }) => agentName}
        loading={usage.isPending}
        fetching={usage.isPlaceholderData}
        empty="Bu davrda so'rov bo'lmagan"
      />
      <Group justify="space-between" mt="xs">
        <Text size="sm" fw={600}>
          So'rovlar
        </Text>
        <Select
          size="xs"
          placeholder="Barcha natijalar"
          aria-label="Natija"
          data={STATUS_OPTIONS}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage({ page: 1, size });
          }}
          clearable
          w={180}
        />
      </Group>
      <DataTable
        columns={REQUEST_COLUMNS}
        rows={requests.data?.items}
        getRowKey={(request) => request.id}
        loading={requests.isPending}
        fetching={requests.isPlaceholderData}
        empty="So'rov yo'q"
        pagination={
          requests.data && requests.data.total > 0
            ? {
                page,
                size,
                totalElements: requests.data.total,
                totalPages: Math.ceil(requests.data.total / size),
                onPageChange: (next) => setPage({ page: next, size }),
                onSizeChange: (next) => setPage({ page: 1, size: next })
              }
            : undefined
        }
      />
    </TabSection>
  );
}
