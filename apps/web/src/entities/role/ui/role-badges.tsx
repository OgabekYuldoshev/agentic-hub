import { SUPER_ADMIN_ROLE } from "@agentic-hub/contracts";
import { Badge, Group, Text } from "@mantine/core";

interface RoleBadgesProps {
  roles: { code: string; name: string }[];
  /** Badges shown before collapsing into "+N" */
  max?: number;
}

export function RoleBadges({ roles, max = 2 }: RoleBadgesProps) {
  if (roles.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        —
      </Text>
    );
  }
  const hidden = roles.slice(max);

  return (
    <Group gap={4} wrap="nowrap">
      {roles.slice(0, max).map(({ code, name }) => (
        <Badge key={code} variant="light" color={code === SUPER_ADMIN_ROLE ? "red" : "brand"}>
          {name}
        </Badge>
      ))}
      {hidden.length > 0 && (
        <Badge variant="default" title={hidden.map(({ name }) => name).join(", ")}>
          +{hidden.length}
        </Badge>
      )}
    </Group>
  );
}
