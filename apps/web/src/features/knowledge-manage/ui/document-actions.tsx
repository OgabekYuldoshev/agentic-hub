import { ActionIcon, Group, Text, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { ArrowClockwiseIcon, DownloadSimpleIcon, TrashIcon } from "@phosphor-icons/react";

import type { KnowledgeDocument } from "@/entities/knowledge";

import { useDeleteDocument, useRetryDocument } from "../model/knowledge-mutations.ts";

interface DocumentActionsProps {
  document: KnowledgeDocument;
  /** Without it a document can only be downloaded */
  canManage: boolean;
  /** For the page of the document itself, which is then gone */
  onDeleted?: () => void;
}

export function DocumentActions({ document, canManage, onDeleted }: DocumentActionsProps) {
  const { mutate: retry, isPending: retrying } = useRetryDocument();
  const { mutate: remove } = useDeleteDocument();

  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Hujjatni o'chirish",
      children: (
        <Text size="sm">"{document.name}" butunlay o'chiriladi va agentlar undan boshqa javob bera olmaydi.</Text>
      ),
      labels: { confirm: "O'chirish", cancel: "Bekor qilish" },
      confirmProps: { color: "red" },
      onConfirm: () => remove({ id: document.id }, { onSuccess: onDeleted })
    });

  return (
    <Group gap={4} wrap="nowrap" justify="flex-end">
      {canManage && document.status === "FAILED" && (
        <Tooltip label="Qayta urinish">
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label={`Qayta urinish: ${document.name}`}
            loading={retrying}
            onClick={() => retry({ id: document.id })}
          >
            <ArrowClockwiseIcon size={18} />
          </ActionIcon>
        </Tooltip>
      )}
      <Tooltip label="Yuklab olish">
        <ActionIcon
          component="a"
          href={document.url}
          download
          variant="subtle"
          color="gray"
          aria-label={`Yuklab olish: ${document.name}`}
        >
          <DownloadSimpleIcon size={18} />
        </ActionIcon>
      </Tooltip>
      {canManage && (
        <Tooltip label="O'chirish">
          <ActionIcon variant="subtle" color="red" aria-label={`O'chirish: ${document.name}`} onClick={confirmDelete}>
            <TrashIcon size={18} />
          </ActionIcon>
        </Tooltip>
      )}
    </Group>
  );
}
