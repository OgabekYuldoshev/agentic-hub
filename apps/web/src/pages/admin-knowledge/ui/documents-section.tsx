import { KNOWLEDGE_DOCUMENT_STATUSES, KNOWLEDGE_QUERY_MAX } from "@adliya/contracts";
import { Group, SegmentedControl, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import { DocumentActions, UPLOAD_HINT } from "@/features/knowledge-manage";

import { KNOWLEDGE_STATUS_LABELS, type KnowledgeDocument, KnowledgeStatusBadge } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SearchInput } from "@/shared/ui/search-input";

import { FoundPassages } from "./found-passages.tsx";

const POLL_MS = 2000;
const NAME_SEARCH_MAX = 100;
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

/** By name in the list, or by meaning in what the documents say. */
const MODES = ["name", "meaning"] as const;
type Mode = (typeof MODES)[number];
const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "name", label: "Oddiy" },
  { value: "meaning", label: "Mazmun bo'yicha" }
];

interface DocumentsSectionProps {
  knowledgeBaseId: string;
  /** Nothing is uploaded yet: nothing to search or to page through */
  isEmpty: boolean;
  canManage: boolean;
}

/** The documents of a base: finding them, or a passage in them, and watching new ones become ready. */
export function DocumentsSection({ knowledgeBaseId, isEmpty, canManage }: DocumentsSectionProps) {
  const list = useListSearch(["name", "createdAt"]);
  const [mode, setMode] = useQueryState("mode", parseAsStringLiteral(MODES).withDefault("name"));
  const [status, setStatus] = useQueryState("status", parseAsStringLiteral(KNOWLEDGE_DOCUMENT_STATUSES));
  const byMeaning = mode === "meaning" && !isEmpty;
  const { data, isPending, isPlaceholderData, error } = useQuery(
    trpc.knowledge.documents.list.queryOptions(
      { ...list.params, knowledgeBaseId, status: status ?? undefined },
      {
        ...listQueryOptions,
        enabled: !byMeaning,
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

  const changeMode = (next: Mode) => {
    void setMode(next);
    // A question may be longer than a name
    if (next === "name") list.setSearch(list.state.search?.slice(0, NAME_SEARCH_MAX) ?? null);
  };

  return (
    <Stack gap="sm">
      {!isEmpty && (
        <Group gap="sm">
          <SegmentedControl
            aria-label="Qidiruv turi"
            data={MODE_OPTIONS}
            value={mode}
            onChange={(value) => changeMode(value as Mode)}
          />
          <SearchInput
            value={list.state.search}
            onChange={list.setSearch}
            placeholder={byMeaning ? "Masalan, nikoh yoshi necha yosh?" : "Hujjat nomi"}
            maxLength={byMeaning ? KNOWLEDGE_QUERY_MAX : NAME_SEARCH_MAX}
            // Every search by meaning is work for the embedding model
            delay={byMeaning ? 700 : undefined}
            w={{ base: "100%", sm: byMeaning ? 420 : 260 }}
            aria-label="Qidirish"
          />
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
