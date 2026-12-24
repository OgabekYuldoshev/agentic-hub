import type { ReactNode } from "react";
import { Button, Group, Stack, Text } from "@mantine/core";
import { PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AiProviderActionsMenu, AiProviderForm } from "@/features/ai-manage";

import { AI_PROVIDER_KIND_LABELS, AiActiveBadge, AiLocationBadge, type AiProvider } from "@/entities/ai-model";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { useDrawerState } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawer } from "@/shared/ui/side-drawer";

const TITLES = { create: "Yangi ulanish", edit: "Ulanishni tahrirlash" };
const DRAWERS = ["create", "edit"] as const;

/** `tabs` share a row with the section's own button. */
export function ProvidersSection({ tabs }: { tabs: ReactNode }) {
  const canManage = useCan()("AI_MODEL_MANAGE");
  const { drawer, id, open, close } = useDrawerState(DRAWERS);
  const { data: providers, isPending, error } = useQuery(trpc.ai.providers.list.queryOptions());
  const chosen = providers?.find((provider) => provider.id === id);
  const edit = (provider: AiProvider) => open("edit", provider.id);

  const columns: DataTableColumn<AiProvider>[] = [
    {
      key: "name",
      header: "Ulanish",
      render: (provider) => (
        <Stack gap={0}>
          <Text size="sm" fw={500}>
            {provider.name}
          </Text>
          <Text size="xs" c="dimmed">
            {provider.baseUrl ?? AI_PROVIDER_KIND_LABELS[provider.kind]}
          </Text>
        </Stack>
      )
    },
    {
      key: "location",
      header: "Joylashuvi",
      width: 120,
      render: (provider) => <AiLocationBadge isExternal={provider.isExternal} />
    },
    {
      key: "key",
      header: "API kalit",
      width: 120,
      render: (provider) => (
        <Text size="sm" c={provider.hasKey ? undefined : "dimmed"}>
          {provider.hasKey ? "Kiritilgan" : "Yo'q"}
        </Text>
      )
    },
    {
      key: "models",
      header: "Modellar",
      width: 100,
      render: (provider) => (
        <Text size="sm" c={provider.modelCount ? undefined : "dimmed"}>
          {provider.modelCount} ta
        </Text>
      )
    },
    {
      key: "status",
      header: "Holat",
      width: 110,
      render: (provider) => <AiActiveBadge isActive={provider.isActive} />
    }
  ];
  if (canManage) {
    columns.push({
      key: "actions",
      header: "",
      width: 48,
      align: "right",
      interactive: true,
      render: (provider) => <AiProviderActionsMenu provider={provider} onEdit={edit} />
    });
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" gap="sm">
        {tabs}
        {canManage && (
          <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
            Qo'shish
          </Button>
        )}
      </Group>
      <FormErrorAlert error={error} />
      <DataTable
        columns={columns}
        rows={providers}
        getRowKey={(provider) => provider.id}
        loading={isPending}
        onRowClick={canManage ? edit : undefined}
        empty="Hali ulanish yo'q"
      />
      <SideDrawer
        opened={canManage && (drawer === "create" || (drawer !== null && chosen !== undefined))}
        onClose={close}
        title={drawer && TITLES[drawer]}
      >
        {drawer === "create" && <AiProviderForm onDone={close} />}
        {drawer === "edit" && chosen && <AiProviderForm key={chosen.id} provider={chosen} onDone={close} />}
      </SideDrawer>
    </Stack>
  );
}
