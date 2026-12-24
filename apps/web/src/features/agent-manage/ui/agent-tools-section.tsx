import type { ReactNode } from "react";
import { Link } from "react-router";
import { AGENT_TOOLS_MAX } from "@adliya/contracts";
import { Alert, Anchor, Badge, Group, Stack, Text } from "@mantine/core";
import { InfoIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import type { Agent } from "@/entities/agent";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { toolServerPath } from "@/shared/config/routes.ts";
import { CheckboxSelect } from "@/shared/ui/checkbox-select";
import { SectionCard } from "@/shared/ui/section-layout";

interface AgentToolsSectionProps {
  /** The tools saved with the agent: known even to those who may not see the others */
  attached: Agent["tools"];
  /** As the form stands now: it decides which systems fit */
  internalOnly: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  error?: ReactNode;
  readOnly: boolean;
  children: ReactNode;
}

/** What the agent may ask other systems. */
export function AgentToolsSection({
  attached,
  internalOnly,
  value,
  onChange,
  error,
  readOnly,
  children
}: AgentToolsSectionProps) {
  const canRead = useCan()("TOOL_READ");
  const { data: options = [] } = useQuery(trpc.tools.options.queryOptions(undefined, { enabled: canRead }));
  // One that is chosen but closed by now is not among the options: it stays in the list to be taken off
  const lost = attached.filter(({ id }) => !options.some((option) => option.id === id));
  const known = [...options.map((option) => ({ ...option, isUsable: option.isActive })), ...lost];
  const chosen = known.filter(({ id }) => value.includes(id));
  const fits = (option: (typeof options)[number]) => (internalOnly ? !option.isExternal : !option.internalOnly);
  const offered = [...options.filter((option) => fits(option) || value.includes(option.id)), ...lost];
  const hidden = known.length - offered.length;

  return (
    <SectionCard
      title="Toollar"
      description="Agent javob berishda shu toollar orqali boshqa tizimlardan ma'lumot so'raydi"
    >
      {!readOnly && canRead && (
        <CheckboxSelect
          label="Toollar"
          description={`Faqat keraklilarini tanlang: ko'p tool modelni chalg'itadi (ko'pi bilan ${AGENT_TOOLS_MAX} ta)`}
          placeholder="Tool tanlang"
          searchable
          nothingFoundMessage="Mos tool topilmadi"
          options={offered.map(({ id, title, serverName }) => ({ value: id, label: title, hint: serverName }))}
          value={value}
          onChange={onChange}
          error={error}
        />
      )}
      {hidden > 0 && !readOnly && (
        <Text size="xs" c="dimmed">
          {hidden} ta tool ko'rsatilmadi:{" "}
          {internalOnly
            ? "ular tashqi tizimniki, bu agent esa faqat ichki tarmoqda ishlaydi"
            : "ularning tizimi faqat ichki modelda ishlaydigan agentlarga ulanadi"}
          .
        </Text>
      )}
      {chosen.length === 0 ? (
        <Text size="sm" c="dimmed">
          Tool ulanmagan: agent boshqa tizimlarga murojaat qilmaydi.
        </Text>
      ) : (
        <Stack gap="xs">
          {chosen.map(({ id, title, serverId, serverName, isUsable }) => (
            <Group key={id} gap="xs">
              <Text size="sm">{title}</Text>
              {canRead ? (
                <Anchor component={Link} to={toolServerPath(serverId)} size="xs">
                  {serverName}
                </Anchor>
              ) : (
                <Text size="xs" c="dimmed">
                  {serverName}
                </Text>
              )}
              {!isUsable && (
                <Badge variant="light" color="red">
                  Ishlamaydi
                </Badge>
              )}
            </Group>
          ))}
        </Stack>
      )}
      {chosen.length > 0 && (
        <Alert color="blue" variant="light" icon={<InfoIcon />}>
          Tizimga umumiy kalit bilan kiriladi: agentdan foydalana oladigan har kim bu toollar qaytargan ma'lumotni
          ko'rishi mumkin.
        </Alert>
      )}
      {children}
    </SectionCard>
  );
}
