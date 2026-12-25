import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { type AgentStatus, INTEGRATION_AGENTS_MAX } from "@agentic-hub/contracts";
import { Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import { AddButton, type Choice, ChosenTable } from "@/features/agent-manage";
import { useIntegrationAgents } from "@/features/integration-manage";

import { AgentStatusBadge } from "@/entities/agent";
import type { Integration } from "@/entities/integration";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { agentPath } from "@/shared/config/routes.ts";
import type { DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { TabSection } from "./tab-section.tsx";

interface Row extends Choice {
  status: AgentStatus;
  /** Unknown until the server has saved it */
  isReady?: boolean;
  closedTools?: string[];
}

const COLUMNS: DataTableColumn<Row>[] = [
  {
    key: "api",
    header: "API orqali",
    render: ({ isReady, closedTools = [] }) => {
      if (isReady === false)
        return (
          <Text size="xs" c="orange">
            Javob bermaydi: agent "Faol" emas yoki ko'rsatmasi yozilmagan
          </Text>
        );
      if (closedTools.length === 0) return <Text size="sm">Javob beradi</Text>;
      return (
        <Text size="xs" c="orange">
          Shaxsiy ma'lumot beradigan toollar yopiq: {closedTools.join(", ")}
        </Text>
      );
    }
  },
  { key: "status", header: "Holati", width: 150, render: ({ status }) => <AgentStatusBadge status={status} /> }
];

interface AgentsSectionProps {
  integration: Integration;
  canManage: boolean;
  tabs: ReactNode;
}

/** Which agents the system may ask. Every change is saved at once. */
export function AgentsSection({ integration, canManage, tabs }: AgentsSectionProps) {
  const navigate = useNavigate();
  const canSeeAgents = useCan()("AGENT_READ");
  const canAdd = canManage && canSeeAgents;
  const options = useQuery(trpc.integrations.agentOptions.queryOptions(undefined, { enabled: canAdd }));
  const { agentIds, setAgentIds } = useIntegrationAgents(integration);
  const known = new Map<string, Row>();
  for (const agent of options.data ?? []) known.set(agent.id, { ...agent, title: agent.name });
  for (const agent of integration.agents) known.set(agent.id, { ...agent, title: agent.name });

  return (
    <TabSection
      tabs={tabs}
      description="Tizim faqat shu agentlardan so'ray oladi"
      actions={
        canAdd && (
          <AddButton
            label="Agent qo'shish"
            choices={[...known.values()].filter(({ id }) => !agentIds.includes(id))}
            onAdd={(id) => setAgentIds([...agentIds, id])}
            disabled={options.isPending || agentIds.length >= INTEGRATION_AGENTS_MAX}
            empty="Qo'shiladigan agent qolmadi"
          />
        )
      }
    >
      <FormErrorAlert error={options.error} />
      <ChosenTable
        label="Agent"
        rows={agentIds.flatMap((id) => known.get(id) ?? [])}
        loading={false}
        columns={COLUMNS}
        onOpen={canSeeAgents ? (id) => void navigate(agentPath(id)) : undefined}
        onRemove={canManage ? (id) => setAgentIds(agentIds.filter((other) => other !== id)) : undefined}
        empty="Agent qo'shilmagan: tizim hali hech narsa so'ray olmaydi"
      />
    </TabSection>
  );
}
