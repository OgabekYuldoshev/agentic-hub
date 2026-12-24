import type { ReactNode } from "react";
import { ActionIcon, Group, Stack, Text, Tooltip } from "@mantine/core";
import { XIcon } from "@phosphor-icons/react";

import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";

/** Something an agent may be given. */
export interface Choice {
  id: string;
  title: string;
  description?: string | null;
  /** Beside the title */
  badge?: ReactNode;
}

interface ChosenTableProps<T extends Choice> {
  /** Heads the first column */
  label: string;
  rows: T[];
  loading: boolean;
  /** After the title */
  columns: DataTableColumn<T>[];
  /** Opens the row */
  onOpen?: (id: string) => void;
  /** None: only for reading */
  onRemove?: (id: string) => void;
  empty: string;
}

/** What an agent was given. */
export function ChosenTable<T extends Choice>({
  label,
  rows,
  loading,
  columns,
  onOpen,
  onRemove,
  empty
}: ChosenTableProps<T>) {
  const all: DataTableColumn<T>[] = [
    {
      key: "title",
      header: label,
      render: ({ title, description, badge }) => (
        <Stack gap={0}>
          <Group gap="xs">
            <Text size="sm" fw={500} style={{ overflowWrap: "anywhere" }}>
              {title}
            </Text>
            {badge}
          </Group>
          {description && (
            <Text size="xs" c="dimmed" lineClamp={2} title={description}>
              {description}
            </Text>
          )}
        </Stack>
      )
    },
    ...columns
  ];
  if (onRemove)
    all.push({
      key: "remove",
      header: "",
      width: 56,
      interactive: true,
      align: "right",
      render: ({ id, title }) => (
        <Tooltip label="Olib tashlash">
          <ActionIcon variant="subtle" color="red" aria-label={`Olib tashlash: ${title}`} onClick={() => onRemove(id)}>
            <XIcon size={16} />
          </ActionIcon>
        </Tooltip>
      )
    });
  return (
    <DataTable
      columns={all}
      rows={rows}
      getRowKey={({ id }) => id}
      loading={loading}
      onRowClick={onOpen && (({ id }) => onOpen(id))}
      empty={empty}
      minWidth={440}
    />
  );
}
