import { Link } from "react-router";
import { Card, Group, SimpleGrid, Text, ThemeIcon } from "@mantine/core";
import {
  BooksIcon,
  ChatCircleTextIcon,
  CpuIcon,
  type Icon,
  PlugsConnectedIcon,
  RobotIcon,
  TimerIcon,
  UserIcon,
  UsersIcon,
  WrenchIcon
} from "@phosphor-icons/react";

import { formatCount, formatSeconds } from "@/entities/integration";

import type { ApiOutputs } from "@/shared/api";
import { ROUTES } from "@/shared/config/routes.ts";

type Overview = ApiOutputs["overview"]["get"];

interface Figure {
  icon: Icon;
  label: string;
  value: string;
  notes: (string | false)[];
  to: string;
}

function agentFigure(agents: NonNullable<Overview["agents"]>): Figure {
  const countOf = (...states: (typeof agents)[number]["health"][]) =>
    agents.filter(({ health }) => states.includes(health)).length;
  const [down, drafts, disabled] = [countOf("DOWN"), countOf("DRAFT"), countOf("DISABLED")];
  return {
    icon: RobotIcon,
    label: "Agentlar",
    value: `${countOf("OK", "WARNING", "DOWN")} ta faol`,
    notes: [
      down > 0 && `${down} ta ishlamayapti`,
      drafts > 0 && `${drafts} ta qoralama`,
      disabled > 0 && `${disabled} ta o'chiq`
    ],
    to: ROUTES.agents
  };
}

function usageFigures({ day, running }: NonNullable<Overview["usage"]>): Figure[] {
  const ended = day.done + day.failed;
  return [
    {
      icon: ChatCircleTextIcon,
      label: "So'rovlar, 24 soat",
      value: formatCount(day.requests),
      notes: [
        ended > 0 && `${Math.floor((day.done / ended) * 100)}% muvaffaqiyatli`,
        running > 0 && `hozir ${running} ta`
      ],
      to: ROUTES.agents
    },
    {
      icon: TimerIcon,
      label: "O'rtacha javob vaqti, 24 soat",
      value: formatSeconds(day.averageMs),
      notes: [day.slowMs !== null && `95% javob ${formatSeconds(day.slowMs)} ichida`],
      to: ROUTES.agents
    }
  ];
}

function figuresOf({ agents, usage, knowledge, tools, models, integrations, users }: Overview): Figure[] {
  const figures: (Figure | null)[] = [
    agents && agentFigure(agents),
    ...(usage ? usageFigures(usage) : []),
    integrations && {
      icon: PlugsConnectedIcon,
      label: "Integratsiyalar",
      value: `${integrations.active} ta faol`,
      notes: [integrations.total > integrations.active && `${integrations.total - integrations.active} ta o'chiq`],
      to: ROUTES.integrations
    },
    knowledge && {
      icon: BooksIcon,
      label: "Bilim bazalari",
      value: `${knowledge.bases} ta`,
      notes: [
        `${formatCount(knowledge.documents)} ta hujjat`,
        knowledge.pending > 0 && `${knowledge.pending} ta navbatda`
      ],
      to: ROUTES.knowledge
    },
    tools && {
      icon: WrenchIcon,
      label: "Toollar",
      value: `${tools.tools} ta`,
      notes: [`${tools.servers} ta faol tizim`],
      to: ROUTES.tools
    },
    models && {
      icon: CpuIcon,
      label: "AI modellar",
      value: `${models.models} ta faol`,
      notes: [`${models.providers} ta ulanish`],
      to: ROUTES.ai
    },
    users && {
      icon: UsersIcon,
      label: "Foydalanuvchilar",
      value: `${formatCount(users.total)} ta`,
      notes: [users.blocked > 0 && `${users.blocked} ta bloklangan`],
      to: ROUTES.users
    }
  ];
  const shown = figures.filter((figure) => figure !== null);
  // Whoever may see nothing of the platform still has an account
  if (shown.length === 0)
    return [
      { icon: UserIcon, label: "Profil", value: "Hisobim", notes: ["Shaxsiy ma'lumotlar va parol"], to: ROUTES.profile }
    ];
  return shown;
}

/** The size of the platform in numbers; each leads to its section. */
export function OverviewFigures({ overview }: { overview: Overview }) {
  return (
    <SimpleGrid cols={{ base: 1, xs: 2, lg: 4 }} spacing="sm">
      {figuresOf(overview).map(({ icon: FigureIcon, label, value, notes, to }) => (
        <Card key={label} component={Link} to={to} p="sm">
          <Group wrap="nowrap" align="flex-start" gap="sm">
            <ThemeIcon variant="light" size="lg">
              <FigureIcon size={20} />
            </ThemeIcon>
            <div>
              <Text size="xs" c="dimmed">
                {label}
              </Text>
              <Text size="lg" fw={600} lh={1.3}>
                {value}
              </Text>
              <Text size="xs" c="dimmed">
                {notes.filter(Boolean).join(" · ")}
              </Text>
            </div>
          </Group>
        </Card>
      ))}
    </SimpleGrid>
  );
}
