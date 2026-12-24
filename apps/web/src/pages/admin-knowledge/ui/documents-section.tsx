import { KNOWLEDGE_DOCUMENT_STATUSES } from "@adliya/contracts";
import { Group, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { DocumentActions, DocumentUpload } from "@/features/knowledge-manage";

import { KNOWLEDGE_STATUS_LABELS, type KnowledgeDocument, KnowledgeStatusBadge } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SearchInput } from "@/shared/ui/search-input";

const POLL_MS = 2000;
const STATUS_OPTIONS = KNOWLEDGE_DOCUMENT_STATUSES.map((value) => ({ value, label: KNOWLEDGE_STATUS_LABELS[value] }));

const isPendingDocument = ({ status }: KnowledgeDocument) => status === "QUEUED" || status === "PROCESSING";

const sizeOf = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const COLUMNS: DataTableColumn<KnowledgeDocument>[] = [
  {
    key: "name",
    header: "Hujjat",
    sortKey: "name",
    render: ({ name, size, pageCount }) => (
      <Stack gap={0}>
        <Text size="sm" fw={500} style={{ overflowWrap: "anywhere" }}>
          {name}
        </Text>
        <Text size="xs" c="dimmed">
          {[sizeOf(size), pageCount !== null && `${pageCount} bet`].filter(Boolean).join(" · ")}
        </Text>
      </Stack>
    )
  },
  {
    key: "status",
    header: "Holat",
    width: 300,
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
    width: 200,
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

/** The documents of a base: adding them and watching them become ready. */
export function DocumentsSection({ knowledgeBaseId, canManage }: { knowledgeBaseId: string; canManage: boolean }) {
  const list = useListSearch(["name", "createdAt"]);
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(KNOWLEDGE_DOCUMENT_STATUSES));
  const { data, isPending, isPlaceholderData, error } = useQuery(
    trpc.knowledge.documents.list.queryOptions(
      { ...list.params, knowledgeBaseId, status: status ?? undefined },
      {
        ...listQueryOptions,
        refetchInterval: (query) => (query.state.data?.items.some(isPendingDocument) ? POLL_MS : false)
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
    <Stack gap="md">
      {canManage && <DocumentUpload knowledgeBaseId={knowledgeBaseId} />}
      <Group gap="sm">
        <SearchInput
          value={list.state.search}
          onChange={list.setSearch}
          placeholder="Hujjat nomi"
          w={{ base: "100%", sm: 260 }}
          aria-label="Qidirish"
        />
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
      </Group>
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data?.items}
        getRowKey={(document) => document.id}
        loading={isPending}
        // Not while it only looks for news every two seconds
        fetching={isPlaceholderData}
        sort={list.state.sort}
        onSortChange={list.setSort}
        empty={list.state.search || status ? "Hujjat topilmadi" : "Hali hujjat yuklanmagan"}
        pagination={
          data && {
            page: data.page,
            size: data.size,
            totalElements: data.total,
            totalPages: Math.ceil(data.total / data.size),
            onPageChange: list.setPage,
            onSizeChange: list.setSize
          }
        }
      />
    </Stack>
  );
}
