import { AGENT_REQUEST_STATUSES } from "@agentic-hub/contracts";
import { CopyButton, Group, Select, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import type { UseQueryResult } from "@tanstack/react-query";
import dayjs from "dayjs";

import type { ApiOutputs } from "@/shared/api";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";

import { formatCount, formatSeconds } from "../model/format.ts";
import { type AgentRequest, REQUEST_STATUS_LABELS } from "../model/types.ts";
import { RequestStatusBadge } from "./request-status-badge.tsx";

/** What tells the requests apart: the agent on a page of an integration, the integration on a page of an agent */
type Subject = "agent" | "integration";

interface RequestFilter {
  page: number;
  size: number;
  status?: AgentRequest["status"];
}

export const ALL_REQUESTS: RequestFilter = { page: 1, size: 10 };

const STATUS_OPTIONS = AGENT_REQUEST_STATUSES.map((value) => ({ value, label: REQUEST_STATUS_LABELS[value] }));

/** The developer of the other system has the same one in `x-request-id`. */
function RequestId({ id }: { id: string }) {
  return (
    <CopyButton value={id}>
      {({ copied, copy }) => (
        <Tooltip label={copied ? "Nusxalandi" : `Nusxalash: ${id}`} maw={340}>
          <UnstyledButton onClick={copy} aria-label={`So'rov ID sini nusxalash: ${id}`}>
            <Text size="xs" c="dimmed" ff="monospace">
              {id.slice(0, 8)}…
            </Text>
          </UnstyledButton>
        </Tooltip>
      )}
    </CopyButton>
  );
}

const columnsOf = (subject: Subject): DataTableColumn<AgentRequest>[] => [
  {
    key: "createdAt",
    header: "Vaqti",
    width: 170,
    render: ({ createdAt }) => <Text size="sm">{dayjs(createdAt).format("DD.MM.YYYY HH:mm:ss")}</Text>
  },
  {
    key: "subject",
    header: subject === "agent" ? "Agent" : "Tizim",
    render: ({ agentName, integrationName, id }) => (
      <Stack gap={0}>
        <Text size="sm">{subject === "agent" ? agentName : integrationName}</Text>
        <RequestId id={id} />
      </Stack>
    )
  },
  {
    key: "status",
    header: "Natija",
    width: 165,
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
    width: 125,
    align: "right",
    render: ({ inputTokens, outputTokens }) => `${formatCount(inputTokens)} / ${formatCount(outputTokens)}`
  },
  { key: "tools", header: "Toollar", width: 80, align: "right", render: ({ toolCalls }) => toolCalls },
  { key: "time", header: "Vaqt", width: 80, align: "right", render: ({ totalMs }) => formatSeconds(totalMs) }
];

const COLUMNS = { agent: columnsOf("agent"), integration: columnsOf("integration") };

interface RequestListProps {
  subject: Subject;
  query: Pick<
    UseQueryResult<ApiOutputs["integrations"]["requests"], unknown>,
    "data" | "isPending" | "isPlaceholderData"
  >;
  filter: RequestFilter;
  onFilterChange: (filter: RequestFilter) => void;
}

/** Questions asked through the API one by one, by how they ended. */
export function RequestList({ subject, query, filter, onFilterChange }: RequestListProps) {
  const { page, size, status } = filter;
  return (
    <>
      <Group justify="space-between" mt="xs">
        <Text size="sm" fw={600}>
          So'rovlar
        </Text>
        <Select
          size="xs"
          placeholder="Barcha natijalar"
          aria-label="Natija"
          data={STATUS_OPTIONS}
          value={status ?? null}
          onChange={(value) => onFilterChange({ page: 1, size, status: value ?? undefined })}
          clearable
          w={180}
        />
      </Group>
      <DataTable
        columns={COLUMNS[subject]}
        rows={query.data?.items}
        getRowKey={(request) => request.id}
        loading={query.isPending}
        fetching={query.isPlaceholderData}
        empty="So'rov yo'q"
        minWidth={680}
        pagination={
          query.data && query.data.total > 0
            ? {
                page,
                size,
                totalElements: query.data.total,
                totalPages: Math.ceil(query.data.total / size),
                onPageChange: (next) => onFilterChange({ ...filter, page: next }),
                onSizeChange: (next) => onFilterChange({ ...filter, page: 1, size: next })
              }
            : undefined
        }
      />
    </>
  );
}
