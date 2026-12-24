import { useEffect, useState } from "react";
import { Loader, Pagination, Paper, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { parseAsInteger, useQueryState } from "nuqs";

import type { KnowledgeContent, KnowledgeDocumentDetails } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { QueryContent } from "@/shared/ui/query-content";

type TableContent = Extract<KnowledgeContent, { kind: "table" }>;
type TextContent = Extract<KnowledgeContent, { kind: "text" }>;

const COLUMN_WIDTH = 170;

/** The server only gives files as downloads, so it is loaded here and shown as what it must be: a PDF. */
function PdfView({ document }: { document: KnowledgeDocumentDetails }) {
  const [address, setAddress] = useState<string | null>(null);
  const { data, error } = useQuery({
    queryKey: ["knowledge-pdf", document.id],
    queryFn: async ({ signal }) => {
      const response = await fetch(document.url, { signal });
      if (!response.ok) throw new Error("Faylni yuklab bo'lmadi");
      return new Blob([await response.arrayBuffer()], { type: "application/pdf" });
    },
    // A file may be big
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY
  });

  useEffect(() => {
    if (!data) return;
    const url = URL.createObjectURL(data);
    setAddress(url);
    return () => URL.revokeObjectURL(url);
  }, [data]);

  if (error) return <FormErrorAlert error={error} />;
  if (!address) return <Loader size="sm" mx="auto" my="xl" />;
  return (
    <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
      <iframe
        src={address}
        title={document.name}
        style={{ display: "block", width: "100%", height: "80vh", border: 0 }}
      />
    </Paper>
  );
}

function TextView({ content, onPage }: { content: TextContent; onPage: (page: number) => void }) {
  const pages = Math.ceil(content.total / content.size);
  return (
    <Paper withBorder radius="md" p="lg">
      <Stack gap="xs" maw={860} mx="auto">
        {content.items.map(({ text, isHeading }, index) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs have nothing else, and never change places
            key={index}
            size="sm"
            fw={isHeading ? 600 : undefined}
            mt={isHeading ? "sm" : undefined}
            style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
          >
            {text}
          </Text>
        ))}
        {pages > 1 && <Pagination size="sm" mt="md" value={content.page} total={pages} onChange={onPage} />}
      </Stack>
    </Paper>
  );
}

const columnsOf = ({ columns }: TableContent): DataTableColumn<TableContent["items"][number]>[] => [
  {
    key: "number",
    header: "#",
    width: 64,
    render: ({ number }) => (
      <Text size="xs" c="dimmed">
        {number}
      </Text>
    )
  },
  ...columns.map((name, index) => ({
    key: String(index),
    header: name,
    render: ({ cells }: TableContent["items"][number]) => (
      <Text size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "break-word" }}>
        {cells[index]}
      </Text>
    )
  }))
];

function ReadContent({ documentId }: { documentId: string }) {
  const list = useListSearch([]);
  const [sheet, setSheet] = useQueryState("sheet", parseAsInteger.withDefault(0));
  const { page, size } = list.params;
  const query = useQuery(
    trpc.knowledge.documents.content.queryOptions(
      { documentId, page, size, sheet: Math.max(0, sheet) },
      listQueryOptions
    )
  );

  return (
    <QueryContent query={query}>
      {(content) => {
        if (content.kind === "pdf") return null;
        if (content.kind === "text") return <TextView content={content} onPage={list.setPage} />;
        return (
          <Stack gap="sm">
            {content.sheets.length > 1 && (
              <Select
                aria-label="Varaq"
                data={content.sheets.map((label, index) => ({ value: String(index), label }))}
                value={String(sheet)}
                onChange={(value) => {
                  void setSheet(Number(value));
                  list.resetPage();
                }}
                allowDeselect={false}
                w={{ base: "100%", sm: 260 }}
              />
            )}
            <DataTable
              columns={columnsOf(content)}
              rows={content.items}
              getRowKey={({ number }) => number}
              fetching={query.isPlaceholderData}
              minWidth={Math.max(720, content.columns.length * COLUMN_WIDTH)}
              empty="Varaq bo'sh"
              pagination={{
                page: content.page,
                size: content.size,
                totalElements: content.total,
                totalPages: Math.ceil(content.total / content.size),
                onPageChange: list.setPage,
                onSizeChange: list.setSize
              }}
            />
          </Stack>
        );
      }}
    </QueryContent>
  );
}

/** A document as its author made it: a PDF as it is, a table with its columns, the text of the others. */
export function DocumentOriginal({ document }: { document: KnowledgeDocumentDetails }) {
  return document.name.toLowerCase().endsWith(".pdf") ? (
    <PdfView document={document} />
  ) : (
    <ReadContent documentId={document.id} />
  );
}
