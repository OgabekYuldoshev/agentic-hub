import { useParams } from "react-router";
import { Button, Group, Stack, Text } from "@mantine/core";
import { PencilSimpleIcon, PlugsConnectedIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { IntegrationForm, IntegrationKeyForm } from "@/features/integration-manage";

import { AiActiveBadge } from "@/entities/ai-model";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { PageBreadcrumb } from "@/shared/ui/page-breadcrumb";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { AgentsSection } from "./agents-section.tsx";
import { DocsButton } from "./docs-button.tsx";
import { KeysSection } from "./keys-section.tsx";
import { ReportSection } from "./report-section.tsx";

/** One system: which agents it may ask, with what keys, and what it has asked. */
export function IntegrationPage() {
  const { id = "" } = useParams();
  const query = useQuery(trpc.integrations.get.queryOptions({ id }));
  const canManage = useCan()("INTEGRATION_MANAGE");
  const { drawer, open, close } = useDrawerState(["edit", "key"]);
  useDocumentTitle(query.data?.name ?? "Integratsiya");

  return (
    <Stack gap="md">
      <PageBreadcrumb
        parent={{ label: "Integratsiyalar", to: ROUTES.integrations, icon: <PlugsConnectedIcon /> }}
        current={query.data?.name}
      />
      <QueryContent query={query}>
        {(integration) => (
          <>
            <Stack gap={6}>
              <PageHeader
                title={integration.name}
                description={integration.description}
                actions={
                  <>
                    <DocsButton />
                    {canManage && (
                      <Button variant="default" leftSection={<PencilSimpleIcon />} onClick={() => open("edit")}>
                        Tahrirlash
                      </Button>
                    )}
                  </>
                }
              />
              <Group gap="xs">
                {!integration.isActive && <AiActiveBadge isActive={false} />}
                <Text size="sm" c="dimmed">
                  Daqiqada {integration.requestsPerMinute} ta so'rov ·{" "}
                  {integration.tokensPerDay === null
                    ? "token cheklanmagan"
                    : `kuniga ${integration.tokensPerDay.toLocaleString("ru")} token`}
                  {integration.actsForUsers && " · foydalanuvchi nomidan so'raydi"}
                </Text>
              </Group>
            </Stack>
            <AgentsSection integration={integration} canManage={canManage} />
            <KeysSection keys={integration.keys} canManage={canManage} onCreate={() => open("key")} />
            <ReportSection integrationId={integration.id} />
            <SideDrawer opened={canManage && drawer === "edit"} onClose={close} title="Integratsiyani tahrirlash">
              {drawer === "edit" && <IntegrationForm integration={integration} onDone={close} />}
            </SideDrawer>
            <SideDrawer opened={canManage && drawer === "key"} onClose={close} title="Yangi API kalit">
              {drawer === "key" && <IntegrationKeyForm integrationId={integration.id} onDone={close} />}
            </SideDrawer>
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
