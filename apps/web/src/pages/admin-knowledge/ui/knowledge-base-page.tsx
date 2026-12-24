import { useParams } from "react-router";
import { Button, Group, Stack, Text } from "@mantine/core";
import { BooksIcon, FilesIcon, MagnifyingGlassIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { KnowledgeBaseForm, KnowledgeSearchTrial } from "@/features/knowledge-manage";

import { InternalOnlyBadge } from "@/entities/knowledge";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { KNOWLEDGE_SECTIONS, type KnowledgeSection, knowledgeBasePath, ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle, useDrawerState } from "@/shared/lib";
import { PageBreadcrumb } from "@/shared/ui/page-breadcrumb";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";
import { SectionLayout, type SectionNavItem } from "@/shared/ui/section-layout";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { DocumentsSection } from "./documents-section.tsx";

const menuOf = (id: string): SectionNavItem<KnowledgeSection>[] => [
  { value: "documents", label: "Hujjatlar", icon: <FilesIcon size={18} />, to: knowledgeBasePath(id) },
  {
    value: "search",
    label: "Qidiruvni sinash",
    icon: <MagnifyingGlassIcon size={18} />,
    to: knowledgeBasePath(id, "search")
  }
];

/** One knowledge base: its documents, and a search to see what agents will find in them. */
export function KnowledgeBasePage() {
  const { id = "", section } = useParams();
  const active = KNOWLEDGE_SECTIONS.find((candidate) => candidate === section) ?? "documents";
  const query = useQuery(trpc.knowledge.bases.get.queryOptions({ id }));
  const canManage = useCan()("KNOWLEDGE_MANAGE");
  const { drawer, open, close } = useDrawerState(["edit"]);
  useDocumentTitle(query.data?.name ?? "Bilim bazasi");

  return (
    <Stack gap="md">
      <PageBreadcrumb
        parent={{ label: "Bilim bazalari", to: ROUTES.knowledge, icon: <BooksIcon /> }}
        current={query.data?.name}
      />
      <QueryContent query={query}>
        {(base) => (
          <>
            <PageHeader
              title={base.name}
              description={base.description}
              actions={
                canManage && (
                  <Button variant="default" leftSection={<PencilSimpleIcon />} onClick={() => open("edit")}>
                    Tahrirlash
                  </Button>
                )
              }
            />
            <Group gap="xs">
              {base.internalOnly && <InternalOnlyBadge />}
              <Text size="sm" c="dimmed">
                {base.agents.length > 0
                  ? `Foydalanadigan agentlar: ${base.agents.map(({ name }) => name).join(", ")}`
                  : "Hali hech bir agentga ulanmagan"}
              </Text>
            </Group>
            <SectionLayout items={menuOf(base.id)} active={active} label="Bilim bazasi bo'limlari">
              {active === "documents" ? (
                <DocumentsSection key={base.id} knowledgeBaseId={base.id} canManage={canManage} />
              ) : (
                <KnowledgeSearchTrial key={base.id} knowledgeBaseId={base.id} />
              )}
            </SectionLayout>
            <SideDrawer opened={canManage && drawer === "edit"} onClose={close} title="Bilim bazasini tahrirlash">
              {drawer === "edit" && <KnowledgeBaseForm base={base} onDone={close} />}
            </SideDrawer>
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
