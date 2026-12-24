import { Link, useParams } from "react-router";
import { Anchor, Button, Group, Stack, Text } from "@mantine/core";
import { ArrowLeftIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AgentForm, AgentSettingsForm } from "@/features/agent-manage";
import { AgentTrial } from "@/features/ai-playground";

import { AgentStatusBadge } from "@/entities/agent";
import { AiLocationBadge } from "@/entities/ai-model";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawer } from "@/shared/ui/side-drawer";

/** One agent: its instructions and roles on the page, the rest in the drawer it was made in. */
export function AgentPage() {
  const { id = "" } = useParams();
  const query = useQuery(trpc.agents.get.queryOptions({ id }));
  const canManage = useCan()("AGENT_MANAGE");
  const { drawer, open, close } = useDrawerState(["edit"]);
  useDocumentTitle(query.data?.name ?? "Agent");

  return (
    <Stack gap="md">
      <Anchor component={Link} to={ROUTES.agents} size="sm" w="fit-content">
        <Group gap={6}>
          <ArrowLeftIcon /> Agentlar
        </Group>
      </Anchor>
      <QueryContent query={query}>
        {(agent) => (
          <>
            <PageHeader
              title={agent.name}
              description={agent.description}
              actions={
                canManage && (
                  <Button variant="default" leftSection={<PencilSimpleIcon />} onClick={() => open("edit")}>
                    Tahrirlash
                  </Button>
                )
              }
            />
            <Group gap="xs">
              <AgentStatusBadge status={agent.status} />
              <Text size="sm">{agent.model.name}</Text>
              <AiLocationBadge isExternal={agent.model.isExternal} />
              {!agent.model.isActive && (
                <Text size="sm" c="red">
                  Model o'chirib qo'yilgan
                </Text>
              )}
            </Group>
            <AgentSettingsForm
              key={agent.id}
              agent={agent}
              aside={(draft) => <AgentTrial name={agent.name} draft={{ ...draft, modelId: agent.model.id }} />}
            />
            <SideDrawer opened={canManage && drawer === "edit"} onClose={close} title="Agentni tahrirlash">
              {drawer === "edit" && <AgentForm agent={agent} onDone={close} />}
            </SideDrawer>
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
