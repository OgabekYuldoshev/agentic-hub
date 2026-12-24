import type { ReactNode } from "react";
import { Badge, Button, Group, Stack, Text } from "@mantine/core";
import { ChatCircleTextIcon, PlusIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AiModelActionsMenu, AiModelForm, KnowledgeModelSelect } from "@/features/ai-manage";
import { AiModelCheck } from "@/features/ai-playground";

import { AI_MODEL_PURPOSE_LABELS, AiActiveBadge, AiLocationBadge, type AiModel } from "@/entities/ai-model";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { useDrawerState } from "@/shared/lib";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawer } from "@/shared/ui/side-drawer";

const DRAWERS = ["create", "edit", "try"] as const;

/** `tabs` share a row with the section's own button. */
export function ModelsSection({ tabs }: { tabs: ReactNode }) {
  const canManage = useCan()("AI_MODEL_MANAGE");
  const { drawer, id, open, close } = useDrawerState(DRAWERS);
  const { data: models, isPending, error } = useQuery(trpc.ai.models.list.queryOptions());
  const chosen = models?.find((model) => model.id === id);
  const edit = (model: AiModel) => open("edit", model.id);

  const columns: DataTableColumn<AiModel>[] = [
    {
      key: "name",
      header: "Model",
      render: (model) => (
        <Stack gap={0}>
          <Text size="sm" fw={500}>
            {model.name}
          </Text>
          <Text size="xs" c="dimmed" ff="monospace">
            {model.modelId}
          </Text>
        </Stack>
      )
    },
    {
      key: "provider",
      header: "Ulanish",
      render: (model) => (
        <Group gap="xs" wrap="nowrap">
          <Text size="sm">{model.provider.name}</Text>
          <AiLocationBadge isExternal={model.provider.isExternal} />
        </Group>
      )
    },
    {
      key: "abilities",
      header: "Imkoniyatlari",
      render: (model) => (
        <Group gap={4}>
          {model.purpose === "EMBEDDING" && <Badge variant="light">{AI_MODEL_PURPOSE_LABELS.EMBEDDING}</Badge>}
          {model.supportsTools && <Badge variant="light">Tool</Badge>}
          {model.supportsVision && <Badge variant="light">Rasm</Badge>}
          {model.contextWindow !== null && (
            <Badge variant="default">{model.contextWindow.toLocaleString("ru-RU")} token</Badge>
          )}
        </Group>
      )
    },
    {
      key: "status",
      header: "Holat",
      width: 110,
      // A model of a switched-off provider does not work either
      render: (model) => <AiActiveBadge isActive={model.isActive && model.provider.isActive} />
    }
  ];
  if (canManage) {
    columns.push({
      key: "actions",
      header: "",
      width: 48,
      align: "right",
      interactive: true,
      render: (model) => <AiModelActionsMenu model={model} onEdit={edit} />
    });
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" gap="sm">
        {tabs}
        {canManage && (
          <Group gap="xs">
            <Button variant="default" leftSection={<ChatCircleTextIcon />} onClick={() => open("try")}>
              Sinash
            </Button>
            <Button leftSection={<PlusIcon />} onClick={() => open("create")}>
              Qo'shish
            </Button>
          </Group>
        )}
      </Group>
      <FormErrorAlert error={error} />
      {models && <KnowledgeModelSelect models={models} canManage={canManage} />}
      <DataTable
        columns={columns}
        rows={models}
        getRowKey={(model) => model.id}
        loading={isPending}
        onRowClick={canManage ? edit : undefined}
        empty="Hali model yo'q"
      />
      <SideDrawer
        opened={canManage && (drawer === "create" || (drawer === "edit" && chosen !== undefined))}
        onClose={close}
        title={drawer === "edit" ? "Modelni tahrirlash" : "Yangi model"}
      >
        {drawer === "create" && <AiModelForm onDone={close} />}
        {drawer === "edit" && chosen && <AiModelForm key={chosen.id} model={chosen} onDone={close} />}
      </SideDrawer>
      <SideDrawer opened={canManage && drawer === "try"} onClose={close} title="Modelni sinash">
        {models && <AiModelCheck models={models} />}
      </SideDrawer>
    </Stack>
  );
}
