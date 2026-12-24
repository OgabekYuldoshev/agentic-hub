import { useNavigate } from "react-router";
import { Button, Group, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { KnowledgeBaseActionsMenu, KnowledgeBaseForm } from "@/features/knowledge-manage";

import { InternalOnlyBadge, type KnowledgeBase, pendingCount } from "@/entities/knowledge";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { knowledgeBasePath } from "@/shared/config/routes.ts";
import { listQueryOptions, useDocumentTitle, useDrawerState, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchInput } from "@/shared/ui/search-input";
import { SideDrawer } from "@/shared/ui/side-drawer";

/** "12 ta", and under it whatever is not ready. */
function DocumentCounts({ base }: { base: KnowledgeBase }) {
  const { READY: ready, FAILED: failed } = base.documents;
  const pending = pendingCount(base);
  return (
    <Stack gap={0}>
      <Text size="sm">{ready + failed + pending} ta</Text>
      {pending > 0 && (
        <Text size="xs" c="dimmed">
          {pending} ta qayta ishlanmoqda
        </Text>
      )}
      {failed > 0 && (
        <Text size="xs" c="red">
          {failed} ta xatolik bilan
        </Text>
      )}
    </Stack>
  );
}

const COLUMNS: DataTableColumn<KnowledgeBase>[] = [
  {
    key: "name",
    header: "Bilim bazasi",
    sortKey: "name",
    render: (base) => (
      <Stack gap={0}>
        <Group gap="xs">
          <Text size="sm" fw={500}>
            {base.name}
          </Text>
          {base.internalOnly && <InternalOnlyBadge />}
        </Group>
        {base.description && (
          <Text size="xs" c="dimmed" lineClamp={2}>
            {base.description}
          </Text>
        )}
      </Stack>
    )
  },
  { key: "documents", header: "Hujjatlar", width: 190, render: (base) => <DocumentCounts base={base} /> },
  {
    key: "agents",
    header: "Agentlar",
    render: (base) => (
      <Text size="sm" c={base.agents.length > 0 ? undefined : "dimmed"} lineClamp={2}>
        {base.agents.map(({ name }) => name).join(", ") || "Ulanmagan"}
      </Text>
    )
  },
  {
    key: "updatedAt",
    header: "Yangilangan",
    sortKey: "updatedAt",
    width: 140,
    render: (base) => (
      <Text size="sm" c="dimmed">
        {dayjs(base.updatedAt).format("DD.MM.YYYY")}
      </Text>
    )
  }
];

export function KnowledgeBasesPage() {
  useDocumentTitle("Bilim bazalari");
  const navigate = useNavigate();
  const canManage = useCan()("KNOWLEDGE_MANAGE");
  const list = useListSearch(["name", "updatedAt"]);
  const { data, isPending, isFetching, error } = useQuery(
    trpc.knowledge.bases.list.queryOptions(list.params, listQueryOptions)
  );
  const { drawer, id, open, close } = useDrawerState(["create", "edit"]);
  const chosen = data?.items.find((base) => base.id === id);

  const columns: DataTableColumn<KnowledgeBase>[] = canManage
    ? [
        ...COLUMNS,
        {
          key: "actions",
          header: "",
          width: 48,
          align: "right",
          interactive: true,
          render: (base) => <KnowledgeBaseActionsMenu base={base} onEdit={() => open("edit", base.id)} />
        }
      ]
    : COLUMNS;

  return (
    <Stack gap="md">
      <PageHeader
        title="Bilim bazalari"
        description="Agentlar javobni shu hujjatlardan qidiradi. Bitta baza bir nechta agentga xizmat qilishi mumkin"
        actions={
          canManage && (
            <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
              Qo'shish
            </Button>
          )
        }
      />
      <SearchInput
        value={list.state.search}
        onChange={list.setSearch}
        placeholder="Nom yoki tavsif"
        w={{ base: "100%", sm: 260 }}
        aria-label="Qidirish"
      />
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data?.items}
        getRowKey={(base) => base.id}
        loading={isPending}
        fetching={isFetching && !isPending}
        sort={list.state.sort}
        onSortChange={list.setSort}
        onRowClick={(base) => void navigate(knowledgeBasePath(base.id))}
        empty="Bilim bazasi topilmadi"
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
      <SideDrawer
        opened={canManage && (drawer === "create" || (drawer === "edit" && chosen !== undefined))}
        onClose={close}
        title={drawer === "edit" ? "Bilim bazasini tahrirlash" : "Yangi bilim bazasi"}
      >
        {/* Its documents come next, so a new base opens at once */}
        {drawer === "create" && (
          <KnowledgeBaseForm onDone={close} onCreated={(created) => void navigate(knowledgeBasePath(created))} />
        )}
        {drawer === "edit" && chosen && <KnowledgeBaseForm key={chosen.id} base={chosen} onDone={close} />}
      </SideDrawer>
    </Stack>
  );
}
