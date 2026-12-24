import { Group, Stack, Text } from "@mantine/core";

import type { User } from "../model/types.ts";
import { UserAvatar } from "./user-avatar.tsx";

/** Avatar, full name and login: how a user is shown in lists. */
export function UserCell({ user }: { user: Pick<User, "fullName" | "username"> }) {
  return (
    <Group gap="sm" wrap="nowrap">
      <UserAvatar user={user} size={34} />
      <Stack gap={0} miw={0}>
        <Text size="sm" fw={500} truncate="end">
          {user.fullName}
        </Text>
        <Text size="xs" c="dimmed" truncate="end">
          @{user.username}
        </Text>
      </Stack>
    </Group>
  );
}
