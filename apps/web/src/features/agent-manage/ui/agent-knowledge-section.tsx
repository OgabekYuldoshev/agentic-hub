import type { ReactNode } from "react";
import { Link } from "react-router";
import { AGENT_KNOWLEDGE_BASES_MAX } from "@agentic-hub/contracts";
import { Anchor, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import type { Agent } from "@/entities/agent";
import { InternalOnlyBadge } from "@/entities/knowledge";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { knowledgeBasePath } from "@/shared/config/routes.ts";
import type { DataTableColumn } from "@/shared/ui/data-table";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SectionCard } from "@/shared/ui/section-layout";

import { AddButton } from "./add-button.tsx";
import { type Choice, ChosenTable } from "./chosen-table.tsx";

interface Base {
  id: string;
  name: string;
  internalOnly: boolean;
  description?: string | null;
  /** Unknown to those who may not see the bases */
  readyCount?: number;
}

const DOCUMENTS: DataTableColumn<Base & Choice> = {
  key: "documents",
  header: "Hujjatlar",
  width: 150,
  render: ({ id, readyCount = 0 }) => (
    <Anchor component={Link} to={knowledgeBasePath(id)} size="sm" c={readyCount === 0 ? "orange" : undefined}>
      {readyCount === 0 ? "Tayyori yo'q" : `${readyCount} ta tayyor`}
    </Anchor>
  )
};

interface AgentKnowledgeSectionProps {
  /** The bases saved with the agent: known even to those who may not see the others */
  attached: Agent["knowledgeBases"];
  /** It decides which bases fit */
  internalOnly: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  error?: ReactNode;
  readOnly: boolean;
}

/** Which knowledge bases the agent answers from. */
export function AgentKnowledgeSection({
  attached,
  internalOnly,
  value,
  onChange,
  error,
  readOnly
}: AgentKnowledgeSectionProps) {
  const canRead = useCan()("KNOWLEDGE_READ");
  const canChoose = canRead && !readOnly;
  const options = useQuery(trpc.knowledge.bases.options.queryOptions(undefined, { enabled: canRead }));
  const bases: Base[] = options.data ?? attached;
  const offered = bases.filter((base) => internalOnly || !base.internalOnly || value.includes(base.id));
  const rows = offered.map((base) => ({
    ...base,
    title: base.name,
    badge: base.internalOnly && <InternalOnlyBadge />
  }));

  return (
    <SectionCard
      title="Bilim bazasi"
      description="Agent avval shu bazalardagi hujjatlardan qidiradi, keyin topilganiga tayanib, manbasini ko'rsatib javob beradi"
      actions={
        canChoose && (
          <AddButton
            label="Baza qo'shish"
            choices={rows.filter(({ id }) => !value.includes(id))}
            onAdd={(id) => onChange([...value, id])}
            disabled={options.isPending || value.length >= AGENT_KNOWLEDGE_BASES_MAX}
            empty="Qo'shiladigan baza qolmadi"
          />
        )
      }
    >
      <FormErrorAlert error={options.error} />
      {error && (
        <Text size="sm" c="red" role="alert">
          {error}
        </Text>
      )}
      <ChosenTable
        label="Baza"
        rows={value.flatMap((id) => rows.find((row) => row.id === id) ?? [])}
        loading={canRead && options.isPending}
        columns={canRead ? [DOCUMENTS] : []}
        onRemove={canChoose ? (id) => onChange(value.filter((other) => other !== id)) : undefined}
        empty="Baza qo'shilmagan: agent faqat ko'rsatma va modelning o'z bilimiga tayanadi"
      />
      {offered.length < bases.length && (
        <Text size="xs" c="dimmed">
          {bases.length - offered.length} ta baza ko'rsatilmadi: ular faqat ichki modelda ishlaydigan agentga ulanadi.
        </Text>
      )}
      {value.length > 0 && (
        <Text size="xs" c="dimmed">
          Agentdan foydalana oladigan har bir xodim bu hujjatlardagi ma'lumotni javoblarda ko'rishi mumkin.
        </Text>
      )}
    </SectionCard>
  );
}
