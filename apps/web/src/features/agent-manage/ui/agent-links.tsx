import { Fragment } from "react";
import { Link } from "react-router";
import { Anchor, Text } from "@mantine/core";

import { useCan } from "@/entities/session";

import { agentPath } from "@/shared/config/routes.ts";

interface AgentLinksProps {
  agents: { id: string; name: string }[];
  size?: "xs" | "sm";
}

/** The agents that use something; plain names for those who may not open them. */
export function AgentLinks({ agents, size = "sm" }: AgentLinksProps) {
  const canOpen = useCan()("AGENT_READ");
  if (agents.length === 0)
    return (
      <Text span size={size} c="dimmed">
        Ulanmagan
      </Text>
    );
  return (
    <Text span size={size}>
      {agents.map(({ id, name }, index) => (
        <Fragment key={id}>
          {index > 0 && ", "}
          {canOpen ? (
            <Anchor component={Link} to={agentPath(id)} inherit>
              {name}
            </Anchor>
          ) : (
            name
          )}
        </Fragment>
      ))}
    </Text>
  );
}
