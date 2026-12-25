import type { ReactNode } from "react";
import { INTEGRATION_KEYS_MAX } from "@agentic-hub/contracts";
import { ActionIcon, Button, Stack, Text, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { PlusIcon, XIcon } from "@phosphor-icons/react";
import dayjs from "dayjs";

import { useDeleteIntegrationKey } from "@/features/integration-manage";

import type { IntegrationKey } from "@/entities/integration";

import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";

import { TabSection } from "./tab-section.tsx";

const SOON_DAYS = 14;

function Expiry({ expiresAt }: Pick<IntegrationKey, "expiresAt">) {
  if (expiresAt === null) return <Text size="sm">Muddatsiz</Text>;
  const date = dayjs(expiresAt);
  const expired = date.isBefore(dayjs());
  const soon = date.diff(dayjs(), "day") < SOON_DAYS;
  return (
    <Text size="sm" c={(expired && "red") || (soon && "orange") || undefined}>
      {expired ? "Tugagan: " : ""}
      {date.format("DD.MM.YYYY")}
    </Text>
  );
}

const COLUMNS: DataTableColumn<IntegrationKey>[] = [
  {
    key: "name",
    header: "Kalit",
    render: ({ name, prefix }) => (
      <Stack gap={0}>
        <Text size="sm" fw={500}>
          {name}
        </Text>
        <Text size="xs" c="dimmed" ff="monospace">
          {prefix}…
        </Text>
      </Stack>
    )
  },
  {
    key: "lastUsedAt",
    header: "Oxirgi murojaat",
    width: 170,
    render: ({ lastUsedAt }) => (
      <Text size="sm" c={lastUsedAt ? undefined : "dimmed"}>
        {lastUsedAt ? dayjs(lastUsedAt).format("DD.MM.YYYY HH:mm") : "Bo'lmagan"}
      </Text>
    )
  },
  { key: "expiresAt", header: "Muddati", width: 170, render: ({ expiresAt }) => <Expiry expiresAt={expiresAt} /> }
];

interface KeysSectionProps {
  keys: IntegrationKey[];
  canManage: boolean;
  onCreate: () => void;
  tabs: ReactNode;
}

/** Two keys at once let a system change its key without a break. */
export function KeysSection({ keys, canManage, onCreate, tabs }: KeysSectionProps) {
  const { mutate: remove } = useDeleteIntegrationKey();

  const confirmDelete = ({ id, name, prefix }: IntegrationKey) =>
    modals.openConfirmModal({
      title: "Kalitni o'chirish",
      children: (
        <Text size="sm">
          "{name}" ({prefix}…) darhol ishlamay qoladi. Tizim hali undan foydalanayotgan bo'lsa, avval yangi kalit
          yaratib, tizimda almashtiring.
        </Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id })
    });

  const columns: DataTableColumn<IntegrationKey>[] = canManage
    ? [
        ...COLUMNS,
        {
          key: "remove",
          header: "",
          width: 56,
          align: "right",
          render: (key) => (
            <Tooltip label="O'chirish">
              <ActionIcon
                variant="subtle"
                color="red"
                aria-label={`Kalitni o'chirish: ${key.name}`}
                onClick={() => confirmDelete(key)}
              >
                <XIcon size={16} />
              </ActionIcon>
            </Tooltip>
          )
        }
      ]
    : COLUMNS;

  return (
    <TabSection
      tabs={tabs}
      description="Almashtirish uchun yangi kalit yarating, tizimda almashtiring, keyin eskisini o'chiring"
      actions={
        canManage && (
          <Button
            variant="light"
            leftSection={<PlusIcon size={16} />}
            disabled={keys.length >= INTEGRATION_KEYS_MAX}
            onClick={onCreate}
          >
            Kalit yaratish
          </Button>
        )
      }
    >
      <DataTable columns={columns} rows={keys} getRowKey={({ id }) => id} empty="Kalit yaratilmagan" minWidth={440} />
    </TabSection>
  );
}
