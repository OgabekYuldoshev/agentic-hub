import { Alert } from "@mantine/core";
import { WarningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { trpc } from "@/shared/api";

/** Says why documents wait and nothing is found, when that is because of the embedding model. */
export function KnowledgeModelAlert() {
  const { data: model } = useQuery(trpc.knowledge.model.get.queryOptions());
  if (model === undefined || model?.isActive) return null;
  return (
    <Alert color="orange" variant="light" icon={<WarningIcon />}>
      {model
        ? `Bilim bazalari uchun tanlangan model o'chiq: ${model.name}.`
        : "Bilim bazalari uchun model tanlanmagan."}{" "}
      Hujjatlar navbatda kutadi va mazmun bo'yicha qidirilmaydi. Model "AI modellar" sahifasida sozlanadi.
    </Alert>
  );
}
