import { useParams } from "react-router";
import { Button, Group, Stack, Text } from "@mantine/core";
import { ArrowsClockwiseIcon, PencilSimpleIcon, PlusIcon, WrenchIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { ToolServerForm, useSyncToolServer } from "@/features/tool-manage";

import { AiActiveBadge, AiLocationBadge } from "@/entities/ai-model";
import { InternalOnlyBadge } from "@/entities/knowledge";
import { useCan } from "@/entities/session";
import { TOOL_SERVER_KIND_LABELS } from "@/entities/tool";

import { trpc } from "@/shared/api";
import { ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { PageBreadcrumb } from "@/shared/ui/page-breadcrumb";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { ToolsSection } from "./tools-section.tsx";

/** One connected system and its tools. */
export function ToolServerPage() {
  const { id = "" } = useParams();
  const query = useQuery(trpc.tools.servers.get.queryOptions({ id }));
  const canManage = useCan()("TOOL_MANAGE");
  const state = useDrawerState(["edit", "tool", "run"]);
  const { drawer, open, close } = state;
  const { mutate: sync, isPending: syncing } = useSyncToolServer();
  useDocumentTitle(query.data?.name ?? "Tizim");

  return (
    <Stack gap="md">
      <PageBreadcrumb
        parent={{ label: "Toollar", to: ROUTES.tools, icon: <WrenchIcon /> }}
        current={query.data?.name}
      />
      <QueryContent query={query}>
        {(server) => (
          <>
            <Stack gap={6}>
              <PageHeader
                title={server.name}
                description={server.description}
                actions={
                  canManage && (
                    <>
                      {server.kind === "mcp" ? (
                        <Button
                          leftSection={<ArrowsClockwiseIcon />}
                          loading={syncing}
                          onClick={() => sync({ id: server.id })}
                        >
                          Toollarni yangilash
                        </Button>
                      ) : (
                        <Button leftSection={<PlusIcon />} onClick={() => open("tool")}>
                          Tool qo'shish
                        </Button>
                      )}
                      <Button variant="default" leftSection={<PencilSimpleIcon />} onClick={() => open("edit")}>
                        Tahrirlash
                      </Button>
                    </>
                  )
                }
              />
              <Group gap="xs">
                {server.internalOnly ? <InternalOnlyBadge /> : <AiLocationBadge isExternal={server.isExternal} />}
                {!server.isActive && <AiActiveBadge isActive={false} />}
                <Text size="sm" c="dimmed" style={{ overflowWrap: "anywhere" }}>
                  {TOOL_SERVER_KIND_LABELS[server.kind]} · {server.baseUrls.join(", ")}
                </Text>
              </Group>
            </Stack>
            <ToolsSection server={server} canManage={canManage} drawer={state} />
            <SideDrawer opened={canManage && drawer === "edit"} onClose={close} title="Tizimni tahrirlash">
              {drawer === "edit" && <ToolServerForm server={server} onDone={close} />}
            </SideDrawer>
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
