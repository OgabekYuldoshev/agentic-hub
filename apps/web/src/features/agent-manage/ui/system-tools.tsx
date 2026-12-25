import { useState } from "react";
import { Link } from "react-router";
import { AGENT_TOOLS_MAX } from "@agentic-hub/contracts";
import { Anchor, Badge, Checkbox, Group, Stack, Text } from "@mantine/core";

import type { ToolServer } from "@/entities/tool";

import { toolServerPath } from "@/shared/config/routes.ts";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import { SearchInput } from "@/shared/ui/search-input";

export interface SystemTool {
  id: string;
  title: string;
  description: string;
  /** False: the agent may have it, but answers without it */
  isUsable: boolean;
}

interface SystemToolsProps {
  server: ToolServer;
  tools: SystemTool[];
  /** All the tools of the agent, of other systems too */
  value: string[];
  onChange: (ids: string[]) => void;
}

/** The tools of one system: the ticked ones are the agent's. Every tick is saved. */
export function SystemTools({ server, tools, value, onChange }: SystemToolsProps) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const rows = tools.filter(({ title, description }) => `${title} ${description}`.toLowerCase().includes(query));
  const full = value.length >= AGENT_TOOLS_MAX;
  const closed = server.toolCount - server.readableCount;

  const toggle = ({ id }: SystemTool) => {
    if (value.includes(id)) onChange(value.filter((other) => other !== id));
    else if (!full) onChange([...value, id]);
  };

  const columns: DataTableColumn<SystemTool>[] = [
    {
      key: "chosen",
      header: "",
      width: 44,
      interactive: true,
      render: (tool) => (
        <Checkbox
          size="xs"
          checked={value.includes(tool.id)}
          disabled={full && !value.includes(tool.id)}
          onChange={() => toggle(tool)}
          aria-label={tool.title}
        />
      )
    },
    {
      key: "title",
      header: "Tool",
      render: ({ title, description, isUsable }) => (
        <Stack gap={0}>
          <Group gap="xs">
            <Text size="sm" fw={500} style={{ overflowWrap: "anywhere" }}>
              {title}
            </Text>
            {!isUsable && (
              <Badge variant="light" color="red">
                Ishlamaydi
              </Badge>
            )}
          </Group>
          {description !== title && (
            <Text size="xs" c="dimmed" lineClamp={2} title={description}>
              {description}
            </Text>
          )}
        </Stack>
      )
    }
  ];

  return (
    <Stack gap="sm">
      <Text size="sm" c={full ? "orange" : "dimmed"}>
        Agentda {value.length} / {AGENT_TOOLS_MAX} tool. Faqat keraklilarini belgilang: ko'p tool modelni chalg'itadi.
      </Text>
      {tools.length > 5 && (
        <SearchInput
          value={search}
          onChange={(next) => setSearch(next ?? "")}
          placeholder="Tool nomi yoki tavsifi"
          aria-label="Tool qidirish"
        />
      )}
      <DataTable
        columns={columns}
        rows={rows}
        getRowKey={({ id }) => id}
        onRowClick={toggle}
        empty={query ? "Tool topilmadi" : "Ochiq tool yo'q"}
        minWidth={320}
      />
      {closed > 0 && (
        <Text size="xs" c="dimmed">
          Yana {closed} ta tool yopiq: agentga faqat "O'qiydi" deb belgilanganlari beriladi.{" "}
          <Anchor component={Link} to={toolServerPath(server.id)} size="xs">
            Tizim sahifasida ochish
          </Anchor>
        </Text>
      )}
    </Stack>
  );
}
