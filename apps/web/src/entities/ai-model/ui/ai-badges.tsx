import { Badge } from "@mantine/core";

/** Whether what is sent there leaves the ministry's network. */
export function AiLocationBadge({ isExternal }: { isExternal: boolean }) {
  return (
    <Badge variant="light" color={isExternal ? "orange" : "teal"} style={{ flexShrink: 0 }}>
      {isExternal ? "Tashqi" : "Ichki"}
    </Badge>
  );
}

export function AiActiveBadge({ isActive }: { isActive: boolean }) {
  return (
    <Badge variant="dot" color={isActive ? "teal" : "gray"}>
      {isActive ? "Faol" : "O'chiq"}
    </Badge>
  );
}
