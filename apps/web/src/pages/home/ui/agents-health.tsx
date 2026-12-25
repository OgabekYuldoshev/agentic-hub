import { Link, useNavigate } from "react-router";
import { Anchor, Badge, Group, Stack, Text } from "@mantine/core";

import { formatCount, formatSeconds } from "@/entities/integration";

import type { ApiOutputs } from "@/shared/api";
import { agentPath, ROUTES } from "@/shared/config/routes.ts";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";

type AgentOverview = NonNullable<ApiOutputs["overview"]["get"]["agents"]>[number];

/** The troubled ones come first, so they are always among them */
const SHOWN = 10;

const HEALTH: Record<AgentOverview["health"], { label: string; color: string }> = {
  DOWN: { label: "Ishlamayapti", color: "red" },
  WARNING: { label: "Muammo bor", color: "orange" },
  OK: { label: "Ishlayapti", color: "teal" },
  DRAFT: { label: "Qoralama", color: "yellow" },
  DISABLED: { label: "O'chiq", color: "gray" }
};

const COLUMNS: DataTableColumn<AgentOverview>[] = [
  {
    key: "name",
    header: "Agent",
    render: ({ name, issues }) => (
      <Stack gap={0}>
        <Text size="sm" fw={500}>
          {name}
        </Text>
        {issues.map((issue) => (
          <Text key={issue} size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>
            {issue}
          </Text>
        ))}
      </Stack>
    )
  },
  {
    key: "health",
    header: "Holati",
    width: 160,
    render: ({ health }) => (
      <Badge variant="dot" color={HEALTH[health].color}>
        {HEALTH[health].label}
      </Badge>
    )
  },
  { key: "model", header: "Model", width: 170, render: ({ modelName }) => <Text size="sm">{modelName}</Text> },
  {
    key: "requests",
    header: "So'rovlar, 24 soat",
    width: 160,
    align: "right",
    render: ({ requests }) => formatCount(requests)
  },
  { key: "failed", header: "Xatolik", width: 90, align: "right", render: ({ failed }) => formatCount(failed) },
  {
    key: "average",
    header: "O'rtacha vaqt",
    width: 130,
    align: "right",
    render: ({ averageMs }) => formatSeconds(averageMs)
  }
];

/** Which agents work and which do not. */
export function AgentsHealth({ agents }: { agents: AgentOverview[] }) {
  const navigate = useNavigate();
  return (
    <Stack gap="xs">
      <Group justify="space-between">
        <Text fw={600}>Agentlar holati</Text>
        {agents.length > SHOWN && (
          <Anchor component={Link} to={ROUTES.agents} size="sm">
            Hammasi ({agents.length})
          </Anchor>
        )}
      </Group>
      <DataTable
        columns={COLUMNS}
        rows={agents.slice(0, SHOWN)}
        getRowKey={({ id }) => id}
        onRowClick={({ id }) => void navigate(agentPath(id))}
        empty="Hali agent yo'q"
      />
    </Stack>
  );
}
