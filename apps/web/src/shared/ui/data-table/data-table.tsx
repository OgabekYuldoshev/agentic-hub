import { Fragment, isValidElement, type ReactNode } from "react";
import {
  ActionIcon,
  Center,
  Checkbox,
  Group,
  Pagination,
  Paper,
  Select,
  Skeleton,
  Stack,
  Table,
  Text,
  UnstyledButton
} from "@mantine/core";
import { CaretDownIcon, CaretUpDownIcon, CaretUpIcon } from "@phosphor-icons/react";

import stacked from "@/shared/styles/stacked-table.module.scss";

import classes from "./data-table.module.scss";

interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Backend sort property; makes the header clickable */
  sortKey?: string;
  width?: number | string;
  align?: "left" | "center" | "right";
  /** Stops the row click (action menus, links) */
  interactive?: boolean;
  /** Heads the row's card on phones; by default the first column with a title does */
  phoneTitle?: boolean;
}

/** What `DataTable` puts on a row; a custom row (drag and drop) renders a `Table.Tr` with these. */
interface DataTableRowProps {
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}

interface DataTablePagination {
  /** 1-based */
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onSizeChange: (size: number) => void;
}

/**
 * Row checkboxes for bulk actions: the keys are `getRowKey` as strings; the header box takes the shown rows. While
 * any shown row is selected, `actions` cover the header row, right next to the boxes being ticked.
 */
interface DataTableSelection {
  selected: ReadonlySet<string>;
  onChange: (selected: Set<string>) => void;
  actions?: ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[] | undefined;
  getRowKey: (row: T) => string | number;
  /** First load: skeleton rows */
  loading?: boolean;
  /** Background refetch (new page/filter with previous data kept): dims the rows */
  fetching?: boolean;
  onRowClick?: (row: T) => void;
  /** Renders the row itself, e.g. to make it a drag and drop item; the cells come as `children` */
  renderRow?: (row: T, props: DataTableRowProps) => ReactNode;
  /** Spring sort value, e.g. `"createdAt,desc"` */
  sort?: string | null;
  onSortChange?: (sort: string | null) => void;
  empty?: ReactNode;
  pagination?: DataTablePagination;
  /** Below this width the table scrolls sideways */
  minWidth?: number;
  selection?: DataTableSelection;
}

const PAGE_SIZES = ["10", "20", "50", "100"];

function SortIcon({ direction }: { direction: "asc" | "desc" | null }) {
  if (direction === "asc") return <CaretUpIcon size={14} />;
  if (direction === "desc") return <CaretDownIcon size={14} />;
  return <CaretUpDownIcon size={14} className={classes.sortIdle} />;
}

/** The words of a header that is more than a string, e.g. one with a tooltip */
function headerText(header: ReactNode): string {
  if (typeof header === "string" || typeof header === "number") return String(header);
  if (Array.isArray(header)) return header.map(headerText).join("");
  return isValidElement<{ children?: ReactNode }>(header) ? headerText(header.props.children) : "";
}

/** none → asc → desc → none */
function nextSort(sortKey: string, current: string | null | undefined): string | null {
  if (current === `${sortKey},asc`) return `${sortKey},desc`;
  if (current === `${sortKey},desc`) return null;
  return `${sortKey},asc`;
}

function Footer({ pagination }: { pagination: DataTablePagination }) {
  const { page, size, totalElements, totalPages, onPageChange, onSizeChange } = pagination;
  const from = totalElements === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, totalElements);

  return (
    <Group justify="space-between" gap="sm" p="sm" className={classes.footer}>
      <Group gap="xs">
        <Select
          size="xs"
          w={76}
          data={PAGE_SIZES}
          value={String(size)}
          onChange={(value) => value && onSizeChange(Number(value))}
          allowDeselect={false}
          aria-label="Sahifadagi qatorlar soni"
        />
        <Text size="xs" c="dimmed">
          {from}–{to} / {totalElements} ta
        </Text>
      </Group>
      {totalPages > 1 && <Pagination size="sm" value={page} total={totalPages} onChange={onPageChange} />}
    </Group>
  );
}

/** Phones have no column titles to click: the same sorting as a select and a direction button. */
function PhoneSort<T>({
  columns,
  sort,
  onSortChange
}: {
  columns: DataTableColumn<T>[];
  sort: string | null | undefined;
  onSortChange: (sort: string | null) => void;
}) {
  const options = columns.flatMap(({ sortKey, header }) => {
    const label = headerText(header);
    return sortKey && label ? [{ value: sortKey, label }] : [];
  });
  if (options.length === 0) return null;
  const [sortKey, direction] = sort?.split(",") ?? [];
  const current = options.some((option) => option.value === sortKey) ? sortKey : null;

  return (
    <Group gap="xs" p="sm" wrap="nowrap" hiddenFrom="sm" className={classes.phoneSort}>
      <Select
        size="xs"
        flex={1}
        data={options}
        value={current}
        onChange={(value) => onSortChange(value && `${value},asc`)}
        placeholder="Saralash"
        aria-label="Saralash"
        clearable
      />
      {current && (
        <ActionIcon
          color="gray"
          size={30}
          aria-label={direction === "desc" ? "O'sish tartibida saralash" : "Kamayish tartibida saralash"}
          onClick={() => onSortChange(`${current},${direction === "desc" ? "asc" : "desc"}`)}
        >
          <SortIcon direction={direction === "desc" ? "desc" : "asc"} />
        </ActionIcon>
      )}
    </Group>
  );
}

/**
 * Server-paginated table: rendering, sorting headers, loading and empty states; data fetching stays outside. On phones
 * each row is a card: the first titled column heads it, untitled ones (handle, menu) stand beside it.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  loading,
  fetching,
  onRowClick,
  renderRow,
  sort,
  onSortChange,
  empty = "Ma'lumot topilmadi",
  pagination,
  minWidth = 720,
  selection
}: DataTableProps<T>) {
  const direction = (sortKey: string) => {
    if (sort === `${sortKey},asc`) return "asc";
    if (sort === `${sortKey},desc`) return "desc";
    return null;
  };

  const shownKeys = (rows ?? []).map((row) => String(getRowKey(row)));
  const shownSelected = selection ? shownKeys.filter((key) => selection.selected.has(key)).length : 0;
  const toggle = (key: string) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (!next.delete(key)) next.add(key);
    selection.onChange(next);
  };
  const toggleShown = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    const all = shownKeys.length > 0 && shownSelected === shownKeys.length;
    for (const key of shownKeys) {
      if (all) next.delete(key);
      else next.add(key);
    }
    selection.onChange(next);
  };
  const marked = columns.findIndex((column) => column.phoneTitle);
  const titleIndex = marked === -1 ? columns.findIndex((column) => Boolean(column.header)) : marked;
  const phoneCell = (column: DataTableColumn<T>, index: number) => {
    if (index === titleIndex) return { "data-cell": "title" };
    if (!column.header) return { "data-cell": index < titleIndex ? "lead" : "actions" };
    return { "data-label": headerText(column.header) || undefined };
  };
  const cellKeys = [...(selection ? ["__select"] : []), ...columns.map((column) => column.key)];

  const skeletonRows = Array.from({ length: Math.min(pagination?.size ?? 10, 10) }, (_, index) => index);

  return (
    <Paper radius="md" className={classes.root}>
      {onSortChange && <PhoneSort columns={columns} sort={sort} onSortChange={onSortChange} />}
      {/* Room for the scrollbar only when there is one: no empty strip under the last row otherwise */}
      <Table.ScrollContainer
        minWidth={minWidth}
        scrollAreaProps={{ offsetScrollbars: "present" }}
        classNames={{ scrollContainerInner: stacked.scroll }}
      >
        <Table
          verticalSpacing="sm"
          highlightOnHover={Boolean(onRowClick)}
          data-fetching={fetching || undefined}
          className={stacked.table}
        >
          <Table.Thead className={selection && classes.selectHead}>
            <Table.Tr className={classes.headRow}>
              {selection && (
                <Table.Th w={40} className={classes.check}>
                  <Checkbox
                    size="xs"
                    aria-label="Sahifadagi barcha qatorlarni tanlash"
                    checked={shownKeys.length > 0 && shownSelected === shownKeys.length}
                    indeterminate={shownSelected > 0 && shownSelected < shownKeys.length}
                    disabled={loading || shownKeys.length === 0}
                    onChange={toggleShown}
                  />
                  {shownSelected > 0 && selection.actions && (
                    // Over the column titles, not instead of them: the columns keep their widths
                    <div className={classes.bulkActions}>{selection.actions}</div>
                  )}
                </Table.Th>
              )}
              {columns.map((column) => (
                <Table.Th key={column.key} w={column.width} ta={column.align}>
                  {column.sortKey && onSortChange ? (
                    <UnstyledButton
                      className={classes.sortButton}
                      onClick={() => onSortChange(nextSort(column.sortKey as string, sort))}
                    >
                      {column.header}
                      <SortIcon direction={direction(column.sortKey)} />
                    </UnstyledButton>
                  ) : (
                    column.header
                  )}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody className={classes.body}>
            {loading &&
              skeletonRows.map((index) => (
                <Table.Tr key={index}>
                  {cellKeys.map((cell) => (
                    <Table.Td key={cell}>
                      <Skeleton h={14} radius="sm" />
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            {!loading &&
              rows?.map((row) => {
                const key = String(getRowKey(row));
                const checked = selection?.selected.has(key) ?? false;
                const check = selection && (
                  <Table.Td
                    key="__select"
                    data-cell="lead"
                    className={classes.check}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Checkbox size="xs" aria-label="Qatorni tanlash" checked={checked} onChange={() => toggle(key)} />
                  </Table.Td>
                );
                const columnCells = columns.map((column, index) => (
                  <Table.Td
                    key={column.key}
                    {...phoneCell(column, index)}
                    ta={column.align}
                    onClick={column.interactive ? (event) => event.stopPropagation() : undefined}
                  >
                    {column.render(row)}
                  </Table.Td>
                ));
                const cells = check ? [check, ...columnCells] : columnCells;
                const rowProps = {
                  className:
                    [onRowClick ? classes.clickable : null, checked ? classes.selected : null]
                      .filter(Boolean)
                      .join(" ") || undefined,
                  onClick: onRowClick ? () => onRowClick(row) : undefined,
                  children: cells
                };
                return renderRow ? (
                  <Fragment key={getRowKey(row)}>{renderRow(row, rowProps)}</Fragment>
                ) : (
                  <Table.Tr key={getRowKey(row)} {...rowProps} />
                );
              })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {!loading && rows?.length === 0 && (
        <Center py="xl">
          <Stack align="center" gap={4}>
            <Text c="dimmed">{empty}</Text>
          </Stack>
        </Center>
      )}
      {pagination && !loading && <Footer pagination={pagination} />}
    </Paper>
  );
}

export type { DataTableColumn, DataTablePagination, DataTableRowProps, DataTableSelection };
