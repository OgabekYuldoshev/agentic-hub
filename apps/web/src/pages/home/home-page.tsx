import { Link } from "react-router";
import { Card, Group, SimpleGrid, Stack, Text, ThemeIcon } from "@mantine/core";
import {
  BooksIcon,
  CpuIcon,
  PlugsConnectedIcon,
  RobotIcon,
  ShieldCheckIcon,
  UserIcon,
  UsersIcon,
  WrenchIcon
} from "@phosphor-icons/react";

import { useCan, useSessionUser } from "@/entities/session";

import { ROUTES } from "@/shared/config/routes.ts";
import { useDocumentTitle } from "@/shared/lib";
import { PageHeader } from "@/shared/ui/page-header";

const SECTIONS = [
  {
    to: ROUTES.users,
    icon: UsersIcon,
    title: "Foydalanuvchilar",
    text: "Hisoblar, holat va biriktirilgan rollar",
    permission: "USER_READ"
  },
  {
    to: ROUTES.roles,
    icon: ShieldCheckIcon,
    title: "Rollar",
    text: "Ruxsatlardan rol tuzish va tahrirlash",
    permission: "ROLE_READ"
  },
  {
    to: ROUTES.agents,
    icon: RobotIcon,
    title: "Agentlar",
    text: "Agent yaratish, ko'rsatma yozish, sinash",
    permission: "AGENT_READ"
  },
  {
    to: ROUTES.knowledge,
    icon: BooksIcon,
    title: "Bilim bazalari",
    text: "Agentlar javob qidiradigan hujjatlar",
    permission: "KNOWLEDGE_READ"
  },
  {
    to: ROUTES.tools,
    icon: WrenchIcon,
    title: "Toollar",
    text: "Agentlar murojaat qiladigan tizimlar",
    permission: "TOOL_READ"
  },
  {
    to: ROUTES.ai,
    icon: CpuIcon,
    title: "AI modellar",
    text: "Lokal va bulutdagi modellarni ulash, sinash",
    permission: "AI_MODEL_READ"
  },
  {
    to: ROUTES.integrations,
    icon: PlugsConnectedIcon,
    title: "Integratsiyalar",
    text: "API orqali agentlardan foydalanadigan tizimlar",
    permission: "INTEGRATION_READ"
  },
  { to: ROUTES.profile, icon: UserIcon, title: "Profil", text: "Shaxsiy ma'lumotlar va parol", permission: null }
] as const;

export function HomePage() {
  useDocumentTitle("Bosh sahifa");
  const user = useSessionUser();
  const can = useCan();

  return (
    <Stack gap="md">
      <PageHeader title={`Xush kelibsiz, ${user.fullName}`} description="Kerakli bo'limni tanlang" />
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {SECTIONS.filter(({ permission }) => permission === null || can(permission)).map(
          ({ to, icon: SectionIcon, title, text }) => (
            <Card key={to} component={Link} to={to}>
              <Group wrap="nowrap" align="flex-start">
                <ThemeIcon variant="light" size="lg">
                  <SectionIcon size={20} />
                </ThemeIcon>
                <Stack gap={2}>
                  <Text fw={600}>{title}</Text>
                  <Text size="sm" c="dimmed">
                    {text}
                  </Text>
                </Stack>
              </Group>
            </Card>
          )
        )}
      </SimpleGrid>
    </Stack>
  );
}
