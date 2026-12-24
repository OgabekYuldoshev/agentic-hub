import type { ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Anchor, Group, Stack } from "@mantine/core";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AgentForm } from "@/features/agent-manage";
import { AgentTrial } from "@/features/ai-playground";

import { trpc } from "@/shared/api";
import { agentPath, ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle } from "@/shared/lib";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";

function AgentLayout({ title, children }: { title: string; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <Stack gap="md">
      <Anchor component={Link} to={ROUTES.agents} size="sm" w="fit-content">
        <Group gap={6}>
          <ArrowLeftIcon /> Agentlar
        </Group>
      </Anchor>
      <PageHeader title={title} />
      {children}
    </Stack>
  );
}

export function AgentCreatePage() {
  const navigate = useNavigate();
  return (
    <AgentLayout title="Yangi agent">
      <AgentForm
        onCreated={(id) => void navigate(agentPath(id), { replace: true })}
        aside={(draft) => <AgentTrial name={draft.name} draft={draft} />}
      />
    </AgentLayout>
  );
}

export function AgentEditPage() {
  const { id = "" } = useParams();
  const query = useQuery(trpc.agents.get.queryOptions({ id }));
  return (
    <AgentLayout title={query.data?.name ?? "Agent"}>
      <QueryContent query={query}>
        {(agent) => (
          <AgentForm key={agent.id} agent={agent} aside={(draft) => <AgentTrial name={draft.name} draft={draft} />} />
        )}
      </QueryContent>
    </AgentLayout>
  );
}
