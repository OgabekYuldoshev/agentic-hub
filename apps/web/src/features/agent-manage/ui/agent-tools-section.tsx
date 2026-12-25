import { type ReactNode, useState } from "react";
import { AGENT_TOOLS_MAX } from "@agentic-hub/contracts";
import { Badge, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import type { Agent } from "@/entities/agent";
import { useCan } from "@/entities/session";

import { trpc } from "@/shared/api";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SectionCard } from "@/shared/ui/section-layout";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { AddButton } from "./add-button.tsx";
import { ChosenTable } from "./chosen-table.tsx";
import { SystemTools } from "./system-tools.tsx";

interface AgentToolsSectionProps {
  /** The tools saved with the agent: known even to those who may not see the others */
  attached: Agent["tools"];
  /** It decides which systems fit */
  internalOnly: boolean;
  value: string[];
  onChange: (ids: string[]) => void;
  error?: ReactNode;
  readOnly: boolean;
}

/** Which systems the agent may ask, and with which of their tools. A system is here while it has a ticked tool. */
export function AgentToolsSection({
  attached,
  internalOnly,
  value,
  onChange,
  error,
  readOnly
}: AgentToolsSectionProps) {
  const canRead = useCan()("TOOL_READ");
  const canChoose = canRead && !readOnly;
  const options = useQuery(trpc.tools.options.queryOptions(undefined, { enabled: canRead }));
  const servers = useQuery(trpc.tools.servers.list.queryOptions(undefined, { enabled: canChoose }));
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const fits = (system: { isExternal: boolean; internalOnly: boolean }) =>
    internalOnly ? !system.isExternal : !system.internalOnly;

  const known = [
    ...(options.data ?? []).map((option) => ({ ...option, isUsable: option.isActive && fits(option) })),
    // Closed or gone by now, but the agent still has it: it stays to be taken off
    ...attached
      .filter(({ id }) => !options.data?.some((option) => option.id === id))
      .map((tool) => ({ ...tool, description: "" }))
  ];
  const chosen = known.filter(({ id }) => value.includes(id));
  const systems = [...new Map(chosen.map(({ serverId, serverName }) => [serverId, serverName]))].map(([id, title]) => {
    const own = chosen.filter(({ serverId }) => serverId === id);
    return {
      id,
      title,
      count: own.length,
      description: own.map((tool) => tool.title).join(", "),
      badge: own.some(({ isUsable }) => !isUsable) && (
        <Badge variant="light" color="red">
          Ishlamaydigani bor
        </Badge>
      )
    };
  });

  const addable = (servers.data ?? [])
    .filter((server) => server.isActive && fits(server) && !systems.some(({ id }) => id === server.id))
    .map(({ id, name, readableCount }) => ({
      id,
      title: name,
      description: readableCount > 0 ? `${readableCount} ta ochiq tool` : "Ochiq tool yo'q"
    }));
  const unfit = (servers.data ?? []).filter((server) => !fits(server));
  const opened = servers.data?.find(({ id }) => id === openedId);

  const open = (id: string) => {
    setOpenedId(id);
    setIsOpen(true);
  };
  const remove = (serverId: string) => {
    const own = known.filter((tool) => tool.serverId === serverId).map(({ id }) => id);
    onChange(value.filter((id) => !own.includes(id)));
  };

  return (
    <SectionCard
      title="Toollar"
      description="Agent javob berishda shu tizimlardan ma'lumot so'raydi. Tizimni qo'shib, ichidan kerakli toollarni belgilang"
      actions={
        canChoose && (
          <AddButton
            label="Tizim qo'shish"
            choices={addable}
            onAdd={open}
            disabled={options.isPending || servers.isPending || value.length >= AGENT_TOOLS_MAX}
            empty="Qo'shiladigan tizim qolmadi"
          />
        )
      }
    >
      <FormErrorAlert error={options.error ?? servers.error} />
      {error && (
        <Text size="sm" c="red" role="alert">
          {error}
        </Text>
      )}
      <ChosenTable
        label="Tizim"
        rows={systems}
        loading={canRead && options.isPending}
        columns={[
          { key: "count", header: "Toollar", width: 110, render: ({ count }) => <Text size="sm">{count} ta</Text> }
        ]}
        onOpen={canChoose ? open : undefined}
        onRemove={canChoose ? remove : undefined}
        empty="Tizim qo'shilmagan: agent boshqa tizimlarga murojaat qilmaydi"
      />
      {unfit.length > 0 && (
        <Text size="xs" c="dimmed">
          {internalOnly ? "Tashqi tizimlar ichki agentga ulanmaydi" : "Faqat ichki agentga ulanadigan tizimlar"}:{" "}
          {unfit.map(({ name }) => name).join(", ")}
        </Text>
      )}
      {value.length > 0 && (
        <Text size="xs" c="dimmed">
          Tizimga umumiy kalit bilan kiriladi: agentdan foydalana oladigan har kim bu toollar qaytargan ma'lumotni
          ko'rishi mumkin.
        </Text>
      )}
      <SideDrawer opened={isOpen && opened !== undefined} onClose={() => setIsOpen(false)} title={opened?.name ?? ""}>
        {opened && (
          <SystemTools
            key={opened.id}
            server={opened}
            tools={known.filter(
              ({ serverId, id, isUsable }) => serverId === opened.id && (isUsable || value.includes(id))
            )}
            value={value}
            onChange={onChange}
          />
        )}
      </SideDrawer>
    </SectionCard>
  );
}
