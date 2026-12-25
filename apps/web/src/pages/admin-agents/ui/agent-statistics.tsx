import { useState } from "react";
import { Link } from "react-router";
import { AGENT_STATISTICS_DAYS } from "@agentic-hub/contracts";
import { Anchor, Paper, SegmentedControl, SimpleGrid, Skeleton, Stack, Text } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { ALL_REQUESTS, formatCount, formatSeconds, RequestList } from "@/entities/integration";
import { useCan } from "@/entities/session";

import { type ApiOutputs, trpc } from "@/shared/api";
import { integrationPath } from "@/shared/config/routes.ts";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SectionCard } from "@/shared/ui/section-layout";

import { StatisticsCharts } from "./statistics-charts.tsx";

type Statistics = ApiOutputs["agents"]["statistics"];
type IntegrationUsage = Statistics["integrations"][number];
type FrequentError = Statistics["errors"][number];

/** Often enough to see who is being answered now */
const REFRESH_MS = 15_000;
const DAYS_OPTIONS = AGENT_STATISTICS_DAYS.map((days) => ({
  value: String(days),
  label: days === 1 ? "24 soat" : `${days} kun`
}));

const timeOf = (date: string | null) => (date ? dayjs(date).format("DD.MM.YYYY HH:mm") : "–");

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Paper p="sm">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="lg" fw={600}>
        {value}
      </Text>
      {note && (
        <Text size="xs" c="dimmed">
          {note}
        </Text>
      )}
    </Paper>
  );
}

function Figures({ running, lastRequestAt, totals }: Statistics) {
  const ended = totals.done + totals.failed;
  return (
    <SimpleGrid cols={{ base: 2, lg: 4 }} spacing="sm">
      <Figure label="Hozir javob bermoqda" value={formatCount(running)} />
      <Figure
        label="So'rovlar"
        value={formatCount(totals.requests)}
        note={ended > 0 ? `${Math.floor((totals.done / ended) * 100)}% muvaffaqiyatli` : undefined}
      />
      <Figure
        label="Xatolik"
        value={formatCount(totals.failed)}
        note={totals.cancelled > 0 ? `Uzilgan: ${formatCount(totals.cancelled)}` : undefined}
      />
      <Figure
        label="O'rtacha javob vaqti"
        value={formatSeconds(totals.averageMs)}
        note={totals.slowMs === null ? undefined : `95% javob ${formatSeconds(totals.slowMs)} ichida`}
      />
      <Figure label="Kirish token" value={formatCount(totals.inputTokens)} />
      <Figure label="Chiqish token" value={formatCount(totals.outputTokens)} />
      <Figure label="Tool chaqiruvlari" value={formatCount(totals.toolCalls)} />
      <Figure
        label="Oxirgi so'rov"
        value={lastRequestAt ? dayjs(lastRequestAt).format("DD.MM.YYYY") : "Bo'lmagan"}
        note={lastRequestAt ? dayjs(lastRequestAt).format("HH:mm") : undefined}
      />
    </SimpleGrid>
  );
}

const integrationColumns = (canOpen: boolean): DataTableColumn<IntegrationUsage>[] => [
  {
    key: "name",
    header: "Tizim",
    render: ({ id, name }) =>
      canOpen ? (
        <Anchor component={Link} to={integrationPath(id)} size="sm">
          {name}
        </Anchor>
      ) : (
        <Text size="sm">{name}</Text>
      )
  },
  { key: "requests", header: "So'rovlar", width: 95, align: "right", render: (row) => formatCount(row.requests) },
  { key: "failed", header: "Xatolik", width: 80, align: "right", render: (row) => formatCount(row.failed) },
  { key: "input", header: "Kirish token", width: 115, align: "right", render: (row) => formatCount(row.inputTokens) },
  {
    key: "output",
    header: "Chiqish token",
    width: 125,
    align: "right",
    render: (row) => formatCount(row.outputTokens)
  },
  { key: "average", header: "O'rtacha vaqt", width: 125, align: "right", render: (row) => formatSeconds(row.averageMs) }
];

const ERROR_COLUMNS: DataTableColumn<FrequentError>[] = [
  {
    key: "message",
    header: "Xatolik",
    render: ({ message }) => (
      <Text size="sm" style={{ overflowWrap: "anywhere" }}>
        {message}
      </Text>
    )
  },
  { key: "count", header: "Soni", width: 90, align: "right", render: ({ count }) => formatCount(count) },
  { key: "lastAt", header: "Oxirgisi", width: 160, align: "right", render: ({ lastAt }) => timeOf(lastAt) }
];

function Subtitle({ children }: { children: string }) {
  return (
    <Text size="sm" fw={600} mt="xs">
      {children}
    </Text>
  );
}

/** How much the agent is asked through the API, by whom and how it ends. */
export function AgentStatistics({ agentId: id }: { agentId: string }) {
  const [days, setDays] = useState<(typeof AGENT_STATISTICS_DAYS)[number]>(7);
  const [filter, setFilter] = useState(ALL_REQUESTS);
  const canOpenIntegrations = useCan()("INTEGRATION_READ");
  const live = { placeholderData: keepPreviousData, refetchInterval: REFRESH_MS };
  const statistics = useQuery(trpc.agents.statistics.queryOptions({ id, days }, live));
  const requests = useQuery(trpc.agents.requests.queryOptions({ id, ...filter }, live));
  const { data } = statistics;

  return (
    <SectionCard
      title="Statistika"
      description="API orqali kelgan so'rovlar. Sinash hisobga kirmaydi"
      actions={
        <SegmentedControl
          size="xs"
          aria-label="Davr"
          data={DAYS_OPTIONS}
          value={String(days)}
          onChange={(value) => setDays(AGENT_STATISTICS_DAYS.find((known) => String(known) === value) ?? 7)}
        />
      }
    >
      <FormErrorAlert error={statistics.error ?? requests.error} />
      {statistics.isPending && <Skeleton h={360} radius="md" />}
      {data && (
        <Stack gap="md" opacity={statistics.isPlaceholderData ? 0.55 : undefined}>
          <Figures {...data} />
          {data.totals.requests > 0 && <StatisticsCharts {...data} />}
          <Subtitle>Tizimlar</Subtitle>
          <DataTable
            columns={integrationColumns(canOpenIntegrations)}
            rows={data.integrations}
            getRowKey={(row) => row.id}
            minWidth={660}
            empty="Bu davrda so'rov bo'lmagan"
          />
          {data.errors.length > 0 && (
            <>
              <Subtitle>Ko'p uchragan xatoliklar</Subtitle>
              <DataTable
                columns={ERROR_COLUMNS}
                rows={data.errors}
                getRowKey={({ message }) => message}
                minWidth={440}
              />
            </>
          )}
        </Stack>
      )}
      <RequestList subject="integration" query={requests} filter={filter} onFilterChange={setFilter} />
    </SectionCard>
  );
}
