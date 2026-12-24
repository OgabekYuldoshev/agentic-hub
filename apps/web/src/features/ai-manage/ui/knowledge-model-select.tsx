import { Group, Paper, Select, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useQuery } from "@tanstack/react-query";

import type { AiModel } from "@/entities/ai-model";

import { trpc } from "@/shared/api";

import { useChooseKnowledgeModel, useKnowledgeModelImpact } from "../model/ai-mutations.ts";

/** The model that turns the documents of all knowledge bases, and the questions to them, into vectors. */
export function KnowledgeModelSelect({ models, canManage }: { models: AiModel[]; canManage: boolean }) {
  const { data: chosen, isPending } = useQuery(trpc.knowledge.model.get.queryOptions());
  const { mutate: ask, isPending: asking } = useKnowledgeModelImpact();
  const { mutate: choose, isPending: choosing } = useChooseKnowledgeModel();

  // Documents never go outside; the chosen one stays in sight even when it is switched off
  const usable = models.filter(
    ({ id, purpose, isActive, provider }) =>
      purpose === "EMBEDDING" && !provider.isExternal && ((isActive && provider.isActive) || id === chosen?.id)
  );

  const confirm = (id: string, documents: number) => {
    if (documents === 0) return choose({ id });
    modals.openConfirmModal({
      title: "Bilim bazalari modelini almashtirish",
      children: (
        <Text size="sm">
          {documents} ta hujjat yangi model bilan qaytadan ishlanadi. Tugaguncha agentlar ulardan javob topa olmaydi.
          Hujjat ko'p bo'lsa, bu uzoq davom etishi mumkin.
        </Text>
      ),
      labels: { confirm: "Almashtirish", cancel: "Bekor qilish" },
      onConfirm: () => choose({ id })
    });
  };

  return (
    <Paper withBorder radius="md" p="sm">
      <Group justify="space-between" gap="sm">
        <Stack gap={0}>
          <Text size="sm" fw={500}>
            Bilim bazalari uchun model
          </Text>
          <Text size="xs" c={chosen && !chosen.isActive ? "orange" : "dimmed"}>
            {chosen && !chosen.isActive
              ? "Model o'chiq: hujjatlar navbatda kutadi, qidiruv ishlamaydi"
              : "Hujjat va savollarni qidiruv uchun vektorga aylantiradi. Faqat ichki ulanishdagi embedding modellar"}
          </Text>
        </Stack>
        <Select
          aria-label="Bilim bazalari uchun model"
          placeholder={usable.length > 0 ? "Tanlang" : "Embedding model yo'q"}
          data={usable.map(({ id, name }) => ({ value: id, label: name }))}
          value={chosen?.id ?? null}
          onChange={(id) =>
            id && id !== chosen?.id && ask(id, { onSuccess: ({ documents }) => confirm(id, documents) })
          }
          allowDeselect={false}
          disabled={!canManage || isPending || asking || choosing || usable.length === 0}
          w={{ base: "100%", sm: 260 }}
        />
      </Group>
    </Paper>
  );
}
