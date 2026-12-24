import type { ReactNode } from "react";
import { Link } from "react-router";
import { AGENT_KNOWLEDGE_BASES_MAX } from "@adliya/contracts";
import { Alert, Anchor, Group, Stack, Text } from "@mantine/core";
import { InfoIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import type { Agent } from "@/entities/agent";
import { InternalOnlyBadge } from "@/entities/knowledge";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { knowledgeBasePath } from "@/shared/config/routes.ts";
import { CheckboxSelect } from "@/shared/ui/checkbox-select";
import { SectionCard } from "@/shared/ui/section-layout";

interface AgentKnowledgeSectionProps {
  /** The bases saved with the agent: known even to those who may not see the others */
  attached: Agent["knowledgeBases"];
  value: string[];
  onChange: (ids: string[]) => void;
  error?: ReactNode;
  readOnly: boolean;
  children: ReactNode;
}

/** Which knowledge bases the agent answers from. */
export function AgentKnowledgeSection({
  attached,
  value,
  onChange,
  error,
  readOnly,
  children
}: AgentKnowledgeSectionProps) {
  const canRead = useCan()("KNOWLEDGE_READ");
  const { data: options = attached } = useQuery(
    trpc.knowledge.bases.options.queryOptions(undefined, { enabled: canRead })
  );
  const chosen = options.filter(({ id }) => value.includes(id));

  return (
    <SectionCard
      title="Bilim bazasi"
      description="Agent avval shu bazalardagi hujjatlardan qidiradi, keyin topilganiga tayanib, manbasini ko'rsatib javob beradi"
    >
      {!readOnly && canRead && (
        <CheckboxSelect
          label="Bazalar"
          description={`Bir nechtasi tanlansa, hammasidan birga qidiriladi (ko'pi bilan ${AGENT_KNOWLEDGE_BASES_MAX} ta)`}
          placeholder="Bilim bazasini tanlang"
          searchable
          nothingFoundMessage="Bilim bazasi topilmadi"
          options={options.map(({ id, name, internalOnly }) => ({
            value: id,
            label: name,
            hint: internalOnly ? "Faqat ichki modelda ishlaydigan agent uchun" : undefined
          }))}
          value={value}
          onChange={onChange}
          error={error}
        />
      )}
      {chosen.length === 0 ? (
        <Text size="sm" c="dimmed">
          Baza ulanmagan: agent faqat ko'rsatma va modelning o'z bilimiga tayanadi.
        </Text>
      ) : (
        <Stack gap="xs">
          {chosen.map(({ id, name, internalOnly }) => (
            <Group key={id} gap="xs">
              {canRead ? (
                <Anchor component={Link} to={knowledgeBasePath(id)} size="sm">
                  {name}
                </Anchor>
              ) : (
                <Text size="sm">{name}</Text>
              )}
              {internalOnly && <InternalOnlyBadge />}
            </Group>
          ))}
        </Stack>
      )}
      {chosen.length > 0 && (
        <Alert color="blue" variant="light" icon={<InfoIcon />}>
          Agentdan foydalana oladigan har bir xodim bu hujjatlardagi ma'lumotni javoblarda ko'rishi mumkin.
        </Alert>
      )}
      {children}
    </SectionCard>
  );
}
