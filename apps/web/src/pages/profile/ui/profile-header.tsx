import type { ReactNode } from "react";
import { Group, Paper, Stack, Text, Title } from "@mantine/core";
import { CalendarBlankIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import dayjs from "dayjs";

import { RoleBadges } from "@/entities/role";
import type { SessionUser } from "@/entities/session";
import { UserAvatar } from "@/entities/user";

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <Group gap={6} wrap="nowrap" c="dimmed">
      {icon}
      <Text size="sm" truncate="end">
        {children}
      </Text>
    </Group>
  );
}

/** Who I am at a glance: name, login, roles, email and since when. */
export function ProfileHeader({ user }: { user: SessionUser }) {
  return (
    <Paper p="lg">
      <Group gap="lg" wrap="nowrap" align="flex-start">
        <UserAvatar user={user} size={72} />
        <Stack gap={6} miw={0}>
          <Group gap="sm">
            <Title order={3}>{user.fullName}</Title>
            <Text c="dimmed">@{user.username}</Text>
          </Group>
          <RoleBadges roles={user.roles} max={5} />
          <Group gap="lg" mt={4}>
            {user.email && <Fact icon={<EnvelopeSimpleIcon size={16} />}>{user.email}</Fact>}
            <Fact icon={<CalendarBlankIcon size={16} />}>Tizimda {dayjs(user.createdAt).format("DD.MM.YYYY")} dan</Fact>
          </Group>
        </Stack>
      </Group>
    </Paper>
  );
}
