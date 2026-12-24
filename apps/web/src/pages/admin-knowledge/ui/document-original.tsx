import { type ReactNode, useEffect, useState } from "react";
import { Group, Loader, Pagination, Paper, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { parseAsInteger, useQueryState } from "nuqs";

import type { KnowledgeContent, KnowledgeDocumentDetails } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { listQueryOptions, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { QueryContent } from "@/shared/ui/query-content";
import { SearchInput } from "@/shared/ui/search-input";

import { MarkedText } from "./marked-text.tsx";
import { useOpenedRows } from "./use-opened-rows.ts";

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

interface TextViewProps {
  content: TextContent;
  search: string | null;
  onPage: (page: number) => void;
}

function TextView({ content, search, onPage }: TextViewProps) {
  const pages = Math.ceil(content.total / content.size);
  return (
    <Paper withBorder radius="md" p="lg">
      <Stack gap="xs" maw={860} mx="auto">
        {content.items.map(({ text, isHeading }, index) => (
          <MarkedText
            // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs have nothing else, and never change places
            key={index}
            search={search}
            fw={isHeading ? 600 : undefined}
            mt={isHeading ? "sm" : undefined}
          >
            {text}
          </MarkedText>
        ))}
        {content.total === 0 && (
          <Text size="sm" c="dimmed" ta="center">
            Hech narsa topilmadi
          </Text>
        )}
        {pages > 1 && <Pagination size="sm" mt="md" value={content.page} total={pages} onChange={onPage} />}
      </Stack>
    </Paper>
  );
}

type Row = TableContent["items"][number];

interface TableViewProps {
  content: TableContent;
  search: string | null;
  fetching: boolean;
  list: ReturnType<typeof useListSearch>;
}

function TableView({ content, search, fetching, list }: TableViewProps) {
  const { isOpened, toggle } = useOpenedRows<number>();
  const columns: DataTableColumn<Row>[] = [
    {
      key: "number",
      header: "#",
      width: 56,
      render: ({ number }) => (
        <Text size="xs" c="dimmed">
          {number}
        </Text>
      )
    },
    ...content.columns.map((name, index) => ({
      key: String(index),
      header: name,
      render: ({ number, cells }: Row) => (
        // What was found may stand below the first lines
        <MarkedText search={search} short={!search && !isOpened(number)}>
          {cells[index] ?? ""}
        </MarkedText>
      )
    }))
  ];

  return (
    <DataTable
      columns={columns}
      rows={content.items}
      getRowKey={({ number }) => number}
      onRowClick={search ? undefined : ({ number }) => toggle(number)}
      fetching={fetching}
      minWidth={Math.max(720, content.columns.length * COLUMN_WIDTH)}
      empty={search ? "Hech narsa topilmadi" : "Varaq bo'sh"}
      pagination={
        content.total > 0
          ? {
              page: content.page,
              size: content.size,
              totalElements: content.total,
              totalPages: Math.ceil(content.total / content.size),
              onPageChange: list.setPage,
              onSizeChange: list.setSize
            }
          : undefined
      }
    />
  );
}

function ReadContent({ documentId, tabs }: { documentId: string; tabs: ReactNode }) {
  const list = useListSearch([]);
  const [sheet, setSheet] = useQueryState("sheet", parseAsInteger.withDefault(0));
  const { page, size, search } = list.params;
  const query = useQuery(
    trpc.knowledge.documents.content.queryOptions(
      { documentId, page, size, search, sheet: Math.max(0, sheet) },
      listQueryOptions
    )
  );
  const sheets = query.data?.kind === "table" ? query.data.sheets : [];

  return (
    <Stack gap="sm">
      <Group justify="space-between" gap="sm">
        {tabs}
        <Group gap="xs" w={{ base: "100%", sm: "auto" }}>
          {sheets.length > 1 && (
            <Select
              aria-label="Varaq"
              data={sheets.map((label, index) => ({ value: String(index), label }))}
              value={String(sheet)}
              onChange={(value) => {
                void setSheet(Number(value));
                list.resetPage();
              }}
              allowDeselect={false}
              w={{ base: "100%", sm: 200 }}
            />
          )}
          <SearchInput
            value={list.state.search}
            onChange={list.setSearch}
            placeholder="Matndan qidirish"
            maxLength={100}
            w={{ base: "100%", sm: 260 }}
            aria-label="Matndan qidirish"
          />
        </Group>
      </Group>
      <QueryContent query={query}>
        {(content) => {
          if (content.kind === "pdf") return null;
          if (content.kind === "text")
            return <TextView content={content} search={list.state.search} onPage={list.setPage} />;
          return (
            <TableView
              // The numbers of opened rows belong to one sheet
              key={sheet}
              content={content}
              search={list.state.search}
              fetching={query.isPlaceholderData}
              list={list}
            />
          );
        }}
      </QueryContent>
    </Stack>
  );
}

interface DocumentOriginalProps {
  document: KnowledgeDocumentDetails;
  /** They share a row with the search */
  tabs: ReactNode;
}

/** A document as its author made it: a PDF as it is, a table with its columns, the text of the others. */
export function DocumentOriginal({ document, tabs }: DocumentOriginalProps) {
  if (!document.name.toLowerCase().endsWith(".pdf")) return <ReadContent documentId={document.id} tabs={tabs} />;
  // Its viewer has a search of its own
  return (
    <Stack gap="sm">
      {tabs}
      <PdfView document={document} />
    </Stack>
  );
}
