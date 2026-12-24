import { useNavigate, useParams } from "react-router";
import { Group, Stack, Text } from "@mantine/core";
import { BooksIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { DocumentActions } from "@/features/knowledge-manage";

import {
  DOCUMENT_POLL_MS,
  documentFacts,
  isPendingDocument,
  KnowledgeModelAlert,
  KnowledgeStatusBadge
} from "@/entities/knowledge";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { knowledgeBasePath, ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle } from "@/shared/lib";
import { PageBreadcrumb } from "@/shared/ui/page-breadcrumb";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";

import { DocumentText } from "./document-text.tsx";

/** One document: what was read from it, and the search in it. */
export function KnowledgeDocumentPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const canManage = useCan()("KNOWLEDGE_MANAGE");
  const query = useQuery(
    trpc.knowledge.documents.get.queryOptions(
      { id },
      { refetchInterval: ({ state }) => (state.data && isPendingDocument(state.data) ? DOCUMENT_POLL_MS : false) }
    )
  );
  const base = query.data?.knowledgeBase;
  useDocumentTitle(query.data?.name ?? "Hujjat");

  return (
    <Stack gap="md">
      <PageBreadcrumb
        parent={{ label: "Bilim bazalari", to: ROUTES.knowledge, icon: <BooksIcon /> }}
        via={base && { label: base.name, to: knowledgeBasePath(base.id) }}
        current={query.data?.name}
      />
      <QueryContent query={query}>
        {(document) => (
          <>
            <Stack gap={6}>
              <PageHeader
                title={document.name}
                actions={
                  <DocumentActions
                    document={document}
                    canManage={canManage}
                    onDeleted={() => void navigate(knowledgeBasePath(document.knowledgeBase.id), { replace: true })}
                  />
                }
              />
              <Group gap="xs">
                <KnowledgeStatusBadge status={document.status} />
                <Text size="sm" c="dimmed">
                  {documentFacts(document)} · {dayjs(document.createdAt).format("DD.MM.YYYY HH:mm")} ·{" "}
                  {document.authorLabel}
                </Text>
              </Group>
              {document.error && (
                <Text size="sm" c={document.status === "FAILED" ? "red" : "dimmed"}>
                  {document.error}
                </Text>
              )}
            </Stack>
            <KnowledgeModelAlert />
            {/* Read again once the document becomes ready */}
            <DocumentText key={`${document.id} ${document.status}`} document={document} />
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
