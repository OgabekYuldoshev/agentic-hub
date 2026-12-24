import { USER_STATUSES } from "@adliya/contracts";
import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";

import { UserActionsMenu, UserCreateForm, UserEditForm, UserPasswordForm } from "@/features/user-manage";

import { RoleBadges } from "@/entities/role";
import { Can, useCan } from "@/entities/session";
import { USER_STATUS_LABELS, type User, UserCell, UserStatusBadge } from "@/entities/user";

import { trpc } from "@/shared/api";
import { listQueryOptions, useDocumentTitle, useDrawerState, useListSearch } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { PageHeader } from "@/shared/ui/page-header";
import { SearchInput } from "@/shared/ui/search-input";
import { SideDrawer } from "@/shared/ui/side-drawer";

const DRAWER_TITLES = {
  create: "Yangi foydalanuvchi",
  edit: "Foydalanuvchini tahrirlash",
  password: "Parolni tiklash"
} as const;
const DRAWERS = ["create", "edit", "password"] as const;
const STATUS_OPTIONS = USER_STATUSES.map((value) => ({ value, label: USER_STATUS_LABELS[value] }));

export function UsersPage() {
  useDocumentTitle("Foydalanuvchilar");
  const can = useCan();
  const canEdit = can({ anyOf: ["USER_UPDATE", "ROLE_USER_MANAGE"] });
  const canFilterByRole = can({ anyOf: ["ROLE_READ", "ROLE_USER_MANAGE"] });
  const list = useListSearch(["fullName", "email", "status", "createdAt"]);
  const [filters, setFilters] = useQueryStates({ status: parseAsStringLiteral(USER_STATUSES), role: parseAsString });
  const { drawer, id, open, close } = useDrawerState(DRAWERS);

  const { data: roles = [] } = useQuery({ ...trpc.roles.options.queryOptions(), enabled: canFilterByRole });
  const { data, isPending, isFetching, error } = useQuery(
    trpc.users.list.queryOptions(
      { ...list.params, status: filters.status ?? undefined, role: filters.role ?? undefined },
      listQueryOptions
    )
  );

  const filter = (patch: Partial<typeof filters>) => {
    void setFilters(patch);
    list.resetPage();
  };
  const edit = (user: User) => open("edit", user.id);

  const columns: DataTableColumn<User>[] = [
    { key: "user", header: "Foydalanuvchi", sortKey: "fullName", render: (user) => <UserCell user={user} /> },
    {
      key: "email",
      header: "Elektron pochta",
      sortKey: "email",
      render: (user) => (
        <Text size="sm" c={user.email ? undefined : "dimmed"}>
          {user.email ?? "—"}
        </Text>
      )
    },
    { key: "roles", header: "Rollar", render: (user) => <RoleBadges roles={user.roles} /> },
    { key: "status", header: "Holat", sortKey: "status", render: (user) => <UserStatusBadge status={user.status} /> },
    {
      key: "createdAt",
      header: "Qo'shilgan",
      sortKey: "createdAt",
      render: (user) => (
        <Text size="sm" c="dimmed">
          {dayjs(user.createdAt).format("DD.MM.YYYY")}
        </Text>
      )
    },
    {
      key: "actions",
      header: "",
      width: 48,
      align: "right",
      interactive: true,
      render: (user) => (
        <UserActionsMenu user={user} onEdit={edit} onResetPassword={(target) => open("password", target.id)} />
      )
    }
  ];

  return (
    <Stack gap="md">
      <PageHeader
        title="Foydalanuvchilar"
        description={data ? `Jami ${data.total} ta foydalanuvchi` : "Tizim foydalanuvchilari va ularning rollari"}
        actions={
          <Can permission="USER_CREATE">
            <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
              Qo'shish
            </Button>
          </Can>
        }
      />
      <Group gap="sm">
        <SearchInput
          value={list.state.search}
          onChange={list.setSearch}
          placeholder="Ism, login yoki pochta"
          w={{ base: "100%", sm: 260 }}
          aria-label="Qidirish"
        />
        <Select
          placeholder="Barcha holatlar"
          data={STATUS_OPTIONS}
          value={filters.status}
          onChange={(status) => filter({ status: status as typeof filters.status })}
          clearable
          w={{ base: "100%", sm: 180 }}
          aria-label="Holat"
        />
        {canFilterByRole && (
          <Select
            placeholder="Barcha rollar"
            data={roles.map((role) => ({ value: role.code, label: role.name }))}
            value={filters.role}
            onChange={(role) => filter({ role })}
            clearable
            searchable
            w={{ base: "100%", sm: 200 }}
            aria-label="Rol"
          />
        )}
      </Group>
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={data?.items}
        getRowKey={(user) => user.id}
        loading={isPending}
        fetching={isFetching && !isPending}
        sort={list.state.sort}
        onSortChange={list.setSort}
        onRowClick={canEdit ? edit : undefined}
        empty="Foydalanuvchi topilmadi"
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
        title={drawer && DRAWER_TITLES[drawer]}
      >
        {drawer === "create" && <UserCreateForm onDone={close} />}
        {drawer === "edit" && id && <UserEditForm key={id} userId={id} onDone={close} />}
        {drawer === "password" && id && <UserPasswordForm key={id} userId={id} onDone={close} />}
      </SideDrawer>
    </Stack>
  );
}
