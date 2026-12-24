import { Badge, Button, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { RoleActionsMenu, RoleForm } from "@/features/role-manage";

import type { Role } from "@/entities/role";
import { Can, useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { listQueryOptions, useDocumentTitle, useDrawerState, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchInput } from "@/shared/ui/search-input";
import { SideDrawer } from "@/shared/ui/side-drawer";

const DRAWERS = ["create", "edit", "clone"] as const;

export function RolesPage() {
  useDocumentTitle("Rollar");
  const canEdit = useCan()({ anyOf: ["ROLE_UPDATE", "ROLE_ASSIGN_PERMISSIONS"] });
  const list = useListSearch(["name", "createdAt"]);
  const { drawer, id, open, close } = useDrawerState(DRAWERS);
  const { data, isPending, isFetching, error } = useQuery(trpc.roles.list.queryOptions(list.params, listQueryOptions));
  const edit = (role: Role) => open("edit", role.id);
  const titles = { create: "Yangi rol", edit: canEdit ? "Rolni tahrirlash" : "Rol", clone: "Rolni nusxalash" };

  const columns: DataTableColumn<Role>[] = [
    {
      key: "name",
      header: "Rol",
      sortKey: "name",
      render: (role) => (
        <Stack gap={0}>
          <Text size="sm" fw={500}>
            {role.name}
          </Text>
          <Text size="xs" c="dimmed" ff="monospace">
            {role.code}
          </Text>
        </Stack>
      )
    },
    {
      key: "type",
      header: "Turi",
      width: 110,
      render: (role) => (
        <Badge variant="light" color={role.isSystem ? "red" : "gray"}>
          {role.isSystem ? "Tizim" : "Maxsus"}
        </Badge>
      )
    },
    {
      key: "description",
      header: "Tavsif",
      render: (role) => (
        <Text size="sm" c="dimmed" lineClamp={2}>
          {role.description ?? "—"}
        </Text>
      )
    },
    {
      key: "permissions",
      header: "Ruxsatlar",
      width: 110,
      render: (role) => <Badge variant="light">{role.permissions.length} ta</Badge>
    },
    {
      key: "users",
      header: "Foydalanuvchilar",
      width: 150,
      render: (role) => (
        <Text size="sm" c={role.userCount ? undefined : "dimmed"}>
          {role.userCount} ta
        </Text>
      )
    },
    {
      key: "createdAt",
      header: "Yaratilgan",
      sortKey: "createdAt",
      width: 130,
      render: (role) => (
        <Text size="sm" c="dimmed">
          {dayjs(role.createdAt).format("DD.MM.YYYY")}
        </Text>
      )
    },
    {
      key: "actions",
      header: "",
      width: 48,
      align: "right",
      interactive: true,
      render: (role) => <RoleActionsMenu role={role} onEdit={edit} onClone={(source) => open("clone", source.id)} />
    }
  ];

  return (
    <Stack gap="md">
      <PageHeader
        title="Rollar"
        description="Rollar va ularga biriktirilgan ruxsatlar"
        actions={
          <Can permission="ROLE_CREATE">
            <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
              Qo'shish
            </Button>
          </Can>
        }
      />
      <SearchInput
        value={list.state.search}
        onChange={list.setSearch}
        placeholder="Kod yoki nom"
        w={{ base: "100%", sm: 280 }}
        aria-label="Qidirish"
      />
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data?.items}
        getRowKey={(role) => role.id}
        loading={isPending}
        fetching={isFetching && !isPending}
        sort={list.state.sort}
        onSortChange={list.setSort}
        onRowClick={edit}
        empty="Rol topilmadi"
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
        opened={drawer === "create" || (drawer !== null && id !== null)}
        onClose={close}
        title={drawer && titles[drawer]}
      >
        {drawer && (
          <RoleForm
            key={`${drawer}-${id}`}
            roleId={(drawer === "edit" && id) || undefined}
            cloneOf={(drawer === "clone" && id) || undefined}
            onDone={close}
          />
        )}
      </SideDrawer>
    </Stack>
  );
}
