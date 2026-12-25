import { type ReactNode, useState } from "react";
import { INTEGRATION_REPORT_DAYS } from "@agentic-hub/contracts";
import { SegmentedControl, Text } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { ALL_REQUESTS, formatCount, formatSeconds, RequestList } from "@/entities/integration";

import { type ApiOutputs, trpc } from "@/shared/api";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { TabSection } from "./tab-section.tsx";

type AgentUsage = ApiOutputs["integrations"]["report"][number];

const DAYS_OPTIONS = INTEGRATION_REPORT_DAYS.map((days) => ({
  value: String(days),
  label: days === 1 ? "24 soat" : `${days} kun`
}));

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
  { key: "requests", header: "So'rovlar", width: 110, align: "right", render: ({ requests }) => formatCount(requests) },
  {
    key: "failed",
    header: "Xatolar",
    width: 100,
    align: "right",
    render: ({ failed }) => (
      <Text span size="sm" c={failed > 0 ? "red" : undefined}>
        {formatCount(failed)}
      </Text>
    )
  },
  { key: "input", header: "Kirish token", width: 130, align: "right", render: (row) => formatCount(row.inputTokens) },
  {
    key: "output",
    header: "Chiqish token",
    width: 130,
    align: "right",
    render: (row) => formatCount(row.outputTokens)
  },
  { key: "average", header: "O'rtacha vaqt", width: 130, align: "right", render: (row) => formatSeconds(row.averageMs) }
];

/** What the system has asked and what it cost. The texts themselves are not kept. */
export function ReportSection({ integrationId: id, tabs }: { integrationId: string; tabs: ReactNode }) {
  const [days, setDays] = useState<(typeof INTEGRATION_REPORT_DAYS)[number]>(7);
  const [filter, setFilter] = useState(ALL_REQUESTS);
  const usage = useQuery(trpc.integrations.report.queryOptions({ id, days }, { placeholderData: keepPreviousData }));
  const requests = useQuery(
    trpc.integrations.requests.queryOptions({ id, ...filter }, { placeholderData: keepPreviousData })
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
      <RequestList subject="agent" query={requests} filter={filter} onFilterChange={setFilter} />
    </TabSection>
  );
}
