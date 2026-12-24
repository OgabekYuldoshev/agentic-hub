import type { ReactNode } from "react";
import { Group, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import {
  isPendingDocument,
  type KnowledgeDocumentDetails,
  KnowledgeModelAlert,
  type KnowledgeText
} from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { AiSearch } from "./ai-search.tsx";
import { FoundPassages } from "./found-passages.tsx";
import { MarkedText } from "./marked-text.tsx";
import { useOpenedRows } from "./use-opened-rows.ts";

const columnsFor = (isOpened: (id: string) => boolean): DataTableColumn<KnowledgeText>[] => [
  {
    key: "place",
    header: "Joyi",
    width: 180,
    render: ({ id, heading, page }) => (
      <Stack gap={0}>
        {heading && <MarkedText short={!isOpened(id)}>{heading}</MarkedText>}
        {page !== null && (
          <Text size="xs" c="dimmed">
            {page}-bet
          </Text>
        )}
      </Stack>
    )
  },
  {
    key: "text",
    header: "Matn",
    render: ({ id, text }) => <MarkedText short={!isOpened(id)}>{text}</MarkedText>
  }
];

interface DocumentTextProps {
  document: KnowledgeDocumentDetails;
  /** They share a row with the search */
  tabs: ReactNode;
}

/** The pieces a document is searched by, and that very search. */
export function DocumentText({ document, tabs }: DocumentTextProps) {
  const list = useListSearch([]);
  const { isOpened, toggle } = useOpenedRows<string>();
  const { page, size, search: question } = list.params;
  const { data, isPending, isPlaceholderData, error } = useQuery(
    trpc.knowledge.documents.passages.queryOptions(
      { documentId: document.id, page, size },
      // A document that is processed again gets a new text under the same id
      { ...listQueryOptions, enabled: !question, staleTime: 0 }
    )
  );

  return (
    <Stack gap="sm">
      <Group justify="space-between" gap="sm">
        {tabs}
        <AiSearch question={question ?? null} onSearch={list.setSearch} />
      </Group>
      <KnowledgeModelAlert />
      {question ? (
        <FoundPassages knowledgeBaseId={document.knowledgeBase.id} documentId={document.id} question={question} />
      ) : (
        <>
          <FormErrorAlert error={error} />
          <DataTable
            columns={columnsFor(isOpened)}
            rows={data?.items}
            getRowKey={(passage) => passage.id}
            onRowClick={(passage) => toggle(passage.id)}
            loading={isPending}
            fetching={isPlaceholderData}
            empty={isPendingDocument(document) ? "Parchalar hujjat qayta ishlangach ko'rinadi" : "Parcha yo'q"}
            pagination={
              data && data.total > 0
                ? {
                    page: data.page,
                    size: data.size,
                    totalElements: data.total,
                    totalPages: Math.ceil(data.total / data.size),
                    onPageChange: list.setPage,
                    onSizeChange: list.setSize
                  }
                : undefined
            }
          />
        </>
      )}
    </Stack>
  );
}
