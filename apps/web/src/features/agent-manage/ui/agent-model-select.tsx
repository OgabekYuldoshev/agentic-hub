import { Select, type SelectProps } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";

import { trpc } from "@/shared/api";

interface AgentModelSelectProps extends Omit<SelectProps, "data"> {
  /** External models cannot be chosen */
  internalOnly: boolean;
}

/** The models an agent may run on; the ones it may not are shown, but switched off. */
export function AgentModelSelect({ internalOnly, ...props }: AgentModelSelectProps) {
  const { data: models = [] } = useQuery(trpc.ai.models.list.queryOptions());

  return (
    <Select
      label="Model"
      placeholder="Tanlang"
      searchable
      allowDeselect={false}
      nothingFoundMessage="Model topilmadi"
      {...props}
      data={models
        .filter(({ purpose }) => purpose === "CHAT")
        .map(({ id, name, isActive, provider }) => ({
          value: id,
          label: [name, provider.isExternal && "tashqi", !(isActive && provider.isActive) && "o'chiq"]
            .filter(Boolean)
            .join(" · "),
          disabled: internalOnly && provider.isExternal
        }))}
    />
  );
}
