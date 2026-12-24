import { Highlight, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { parseAsBoolean, useQueryState } from "nuqs";

import { isPendingDocument, type KnowledgeDocumentDetails, type KnowledgeText } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { FoundPassages } from "./found-passages.tsx";
import { type TextQuery, TextSearch } from "./text-search.tsx";

/** The server finds oʻ by any apostrophe, so each way to write it is marked. */
const spellings = (search: string) => [..."'ʻʼ‘’`´"].map((apostrophe) => search.replace(/['ʻʼ‘’`´]/g, apostrophe));

const columnsFor = (search: string | null): DataTableColumn<KnowledgeText>[] => {
  const marked = search ? spellings(search) : [];
  return [
    {
      key: "place",
      header: "Joyi",
      width: 220,
      render: ({ heading, page }) => (
        <Stack gap={0}>
          {heading && (
            <Highlight size="sm" highlight={marked} style={{ overflowWrap: "anywhere" }}>
              {heading}
            </Highlight>
          )}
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
      render: ({ text }) => (
        <Highlight size="sm" highlight={marked} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {text}
        </Highlight>
      )
    }
  ];
};

/** The text of a document in the pieces it is searched by, and the two kinds of search in it. */
export function DocumentText({ document }: { document: KnowledgeDocumentDetails }) {
  const list = useListSearch([]);
  const [ai, setAi] = useQueryState("ai", parseAsBoolean.withDefault(false));
  const { page, size, search } = list.params;
  const query = search ? { text: search, byMeaning: ai } : null;
  const { data, isPending, isPlaceholderData, error } = useQuery(
    trpc.knowledge.documents.passages.queryOptions(
      { documentId: document.id, page, size, search },
      // A document that is processed again gets a new text under the same id
      { ...listQueryOptions, enabled: !query?.byMeaning, staleTime: 0 }
    )
  );

  const onSearch = (next: TextQuery | null) => {
    void setAi(next?.byMeaning || null);
    list.setSearch(next?.text ?? null);
  };

  let empty = "Hech narsa topilmadi";
  if (!search) empty = isPendingDocument(document) ? "Matn hujjat qayta ishlangach ko'rinadi" : "Matn yo'q";

  return (
    <Stack gap="sm">
      <TextSearch query={query} onSearch={onSearch} />
      {query?.byMeaning ? (
        <FoundPassages knowledgeBaseId={document.knowledgeBase.id} documentId={document.id} question={query.text} />
      ) : (
        <>
          <FormErrorAlert error={error} />
          <DataTable
            columns={columnsFor(list.state.search)}
            rows={data?.items}
            getRowKey={(passage) => passage.id}
            loading={isPending}
            fetching={isPlaceholderData}
            empty={empty}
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
