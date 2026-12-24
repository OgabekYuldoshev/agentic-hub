import { useParams } from "react-router";
import { Button, Group, Stack, Text } from "@mantine/core";
import { BooksIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AgentLinks } from "@/features/agent-manage";
import {
  DocumentDropZone,
  DocumentUploadButton,
  KnowledgeBaseForm,
  useUploadDocuments
} from "@/features/knowledge-manage";

import { InternalOnlyBadge, type KnowledgeBase, KnowledgeModelAlert } from "@/entities/knowledge";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { PageBreadcrumb } from "@/shared/ui/page-breadcrumb";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { DocumentsSection } from "./documents-section.tsx";

/** One knowledge base: its documents and the search in them. */
export function KnowledgeBasePage() {
  const { id = "" } = useParams();
  const query = useQuery(trpc.knowledge.bases.get.queryOptions({ id }));
  const canManage = useCan()("KNOWLEDGE_MANAGE");
  const { drawer, open, close } = useDrawerState(["edit"]);
  const uploads = useUploadDocuments(id);
  useDocumentTitle(query.data?.name ?? "Bilim bazasi");

  const documentsOf = (base: KnowledgeBase) => (
    <DocumentsSection
      key={base.id}
      knowledgeBaseId={base.id}
      isEmpty={Object.values(base.documents).every((count) => count === 0)}
      canManage={canManage}
    />
  );

  return (
    <Stack gap="md">
      <PageBreadcrumb
        parent={{ label: "Bilim bazalari", to: ROUTES.knowledge, icon: <BooksIcon /> }}
        current={query.data?.name}
      />
      <QueryContent query={query}>
        {(base) => (
          <>
            <Stack gap={6}>
              <PageHeader
                title={base.name}
                description={base.description}
                actions={
                  canManage && (
                    <>
                      <DocumentUploadButton uploads={uploads} />
                      <Button variant="default" leftSection={<PencilSimpleIcon />} onClick={() => open("edit")}>
                        Tahrirlash
                      </Button>
                    </>
                  )
                }
              />
              <Group gap="xs">
                {base.internalOnly && <InternalOnlyBadge />}
                <Text size="sm" c="dimmed">
                  {base.agents.length > 0 ? (
                    <>
                      Foydalanadigan agentlar: <AgentLinks agents={base.agents} />
                    </>
                  ) : (
                    "Hali hech bir agentga ulanmagan"
                  )}
                </Text>
              </Group>
            </Stack>
            <KnowledgeModelAlert />
            {canManage ? <DocumentDropZone uploads={uploads}>{documentsOf(base)}</DocumentDropZone> : documentsOf(base)}
            <SideDrawer opened={canManage && drawer === "edit"} onClose={close} title="Bilim bazasini tahrirlash">
              {drawer === "edit" && <KnowledgeBaseForm base={base} onDone={close} />}
            </SideDrawer>
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
