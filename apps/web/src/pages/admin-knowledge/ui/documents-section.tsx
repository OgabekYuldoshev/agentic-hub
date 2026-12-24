import { useNavigate } from "react-router";
import { KNOWLEDGE_DOCUMENT_STATUSES } from "@adliya/contracts";
import { Group, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { DocumentActions, UPLOAD_HINT } from "@/features/knowledge-manage";

import {
  DOCUMENT_POLL_MS,
  documentFacts,
  isPendingDocument,
  KNOWLEDGE_STATUS_LABELS,
  type KnowledgeDocument,
  KnowledgeStatusBadge
} from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { knowledgeDocumentPath } from "@/shared/config/routes.ts";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { FoundPassages } from "./found-passages.tsx";
import { SearchModes, useSearchMode } from "./search-modes.tsx";

const STATUS_OPTIONS = KNOWLEDGE_DOCUMENT_STATUSES.map((value) => ({ value, label: KNOWLEDGE_STATUS_LABELS[value] }));

const COLUMNS: DataTableColumn<KnowledgeDocument>[] = [
  {
    key: "name",
    header: "Hujjat",
    sortKey: "name",
    render: (document) => (
      <Stack gap={0}>
        <Text size="sm" fw={500} style={{ overflowWrap: "anywhere" }}>
          {document.name}
        </Text>
        <Text size="xs" c="dimmed">
          {documentFacts(document)}
        </Text>
      </Stack>
    )
  },
  {
    key: "status",
    header: "Holat",
    width: 220,
    render: ({ status, error, unreadPages }) => (
      <Stack gap={2} align="flex-start">
        <KnowledgeStatusBadge status={status} />
        {error && (
          <Text size="xs" c={status === "FAILED" ? "red" : "dimmed"} style={{ overflowWrap: "anywhere" }}>
            {error}
          </Text>
        )}
        {status === "READY" && unreadPages > 0 && (
          <Text size="xs" c="orange">
            {unreadPages} ta betda matn yo'q (skaner), ulardan qidirilmaydi
          </Text>
        )}
      </Stack>
    )
  },
  {
    key: "createdAt",
    header: "Yuklangan",
    sortKey: "createdAt",
    width: 160,
    render: ({ createdAt, authorLabel }) => (
      <Stack gap={0}>
        <Text size="sm">{dayjs(createdAt).format("DD.MM.YYYY HH:mm")}</Text>
        <Text size="xs" c="dimmed" truncate="end">
          {authorLabel}
        </Text>
      </Stack>
    )
  }
];

function NoDocuments({ canManage }: { canManage: boolean }) {
  return (
    <Stack gap={2} align="center" ta="center">
      <Text size="sm">Hali hujjat yuklanmagan</Text>
      {canManage && <Text size="xs">Fayllarni shu yerga tashlang. {UPLOAD_HINT}</Text>}
    </Stack>
  );
}

interface DocumentsSectionProps {
  knowledgeBaseId: string;
  /** Nothing is uploaded yet: nothing to search or to page through */
  isEmpty: boolean;
  canManage: boolean;
}

/** The documents of a base: finding them, or a passage in them, and watching new ones become ready. */
export function DocumentsSection({ knowledgeBaseId, isEmpty, canManage }: DocumentsSectionProps) {
  const navigate = useNavigate();
  const list = useListSearch(["name", "createdAt"]);
  const mode = useSearchMode();
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(KNOWLEDGE_DOCUMENT_STATUSES));
  const byMeaning = mode.byMeaning && !isEmpty;
  const { data, isPending, isPlaceholderData, error } = useQuery(
    trpc.knowledge.documents.list.queryOptions(
      { ...list.params, knowledgeBaseId, status: status ?? undefined },
      {
        ...listQueryOptions,
        enabled: !byMeaning,
        refetchInterval: (query) => (query.state.data?.items.some(isPendingDocument) ? DOCUMENT_POLL_MS : false)
      }
    )
  );

  const columns: DataTableColumn<KnowledgeDocument>[] = [
    ...COLUMNS,
    {
      key: "actions",
      header: "",
      width: 120,
      align: "right",
      interactive: true,
      render: (document) => <DocumentActions document={document} canManage={canManage} />
    }
  ];

  return (
    <Stack gap="sm">
      {!isEmpty && (
        <Group gap="sm">
          <SearchModes mode={mode} list={list} placeholder="Hujjat nomi" />
          {!byMeaning && (
            <Select
              placeholder="Barcha holatlar"
              data={STATUS_OPTIONS}
              value={status}
              onChange={(value) => {
                void setStatus(value);
                list.resetPage();
              }}
              clearable
              w={{ base: "100%", sm: 180 }}
              aria-label="Holat"
            />
          )}
        </Group>
      )}
      {byMeaning ? (
        <FoundPassages knowledgeBaseId={knowledgeBaseId} question={list.state.search ?? ""} />
      ) : (
        <>
          <FormErrorAlert error={error} />
          <DataTable
            columns={columns}
            rows={data?.items}
            getRowKey={(document) => document.id}
            loading={isPending}
            onRowClick={(document) => void navigate(knowledgeDocumentPath(knowledgeBaseId, document.id))}
            // Not while it only looks for news every two seconds
            fetching={isPlaceholderData}
            sort={list.state.sort}
            onSortChange={list.setSort}
            empty={!isEmpty ? "Hujjat topilmadi" : <NoDocuments canManage={canManage} />}
            pagination={
              data && !isEmpty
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
