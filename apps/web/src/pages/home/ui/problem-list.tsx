import { useState } from "react";
import { Link } from "react-router";
import type { Permission } from "@agentic-hub/contracts";
import { Anchor, Button, Group, Paper, Stack, Text } from "@mantine/core";
import { CheckCircleIcon, WarningCircleIcon, WarningIcon } from "@phosphor-icons/react";

import { useCan } from "@/entities/session";

import type { ApiOutputs } from "@/shared/api";
import { agentPath, aiPath, integrationPath, knowledgeBasePath } from "@/shared/config/routes.ts";

type Problem = ApiOutputs["overview"]["get"]["problems"][number];
type SubjectType = Problem["subject"]["type"];

const SHOWN = 6;

const SUBJECTS: Record<SubjectType, { label: string; permission: Permission; path: (id: string) => string }> = {
  agent: { label: "Agent", permission: "AGENT_READ", path: agentPath },
  provider: { label: "AI server", permission: "AI_MODEL_READ", path: () => aiPath("providers") },
  model: { label: "AI model", permission: "AI_MODEL_READ", path: () => aiPath("models") },
  knowledgeBase: { label: "Bilim bazasi", permission: "KNOWLEDGE_READ", path: knowledgeBasePath },
  integration: { label: "Integratsiya", permission: "INTEGRATION_READ", path: integrationPath }
};

function ProblemRow({ problem: { level, message, subject } }: { problem: Problem }) {
  const can = useCan();
  const { label, permission, path } = SUBJECTS[subject.type];
  const critical = level === "CRITICAL";
  const LevelIcon = critical ? WarningCircleIcon : WarningIcon;
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <Text span c={critical ? "red" : "orange"} lh={0} pt={2}>
        <LevelIcon size={18} weight="fill" aria-label={critical ? "Jiddiy" : "Ogohlantirish"} />
      </Text>
      <Text size="sm" style={{ overflowWrap: "anywhere" }}>
        <Text span inherit c="dimmed">
          {label}{" "}
        </Text>
        {can(permission) ? (
          <Anchor component={Link} to={path(subject.id)} inherit fw={600}>
            {subject.name}
          </Anchor>
        ) : (
          <Text span inherit fw={600}>
            {subject.name}
          </Text>
        )}
        {" – "}
        {message}
      </Text>
    </Group>
  );
}

/** What needs somebody's hand, the worst first. */
export function ProblemList({ problems }: { problems: Problem[] }) {
  const [all, setAll] = useState(false);
  const critical = problems.filter(({ level }) => level === "CRITICAL").length;

  if (problems.length === 0)
    return (
      <Paper p="md">
        <Group gap="sm" wrap="nowrap">
          <Text span c="teal" lh={0}>
            <CheckCircleIcon size={22} weight="fill" />
          </Text>
          <Text fw={600}>Hammasi joyida, muammo yo'q</Text>
        </Group>
      </Paper>
    );

  return (
    <Paper p="md">
      <Stack gap="sm">
        <Group gap="xs">
          <Text fw={600}>Muammolar: {problems.length} ta</Text>
          {critical > 0 && (
            <Text size="sm" c="red" fw={500}>
              {critical} tasi jiddiy
            </Text>
          )}
        </Group>
        {(all ? problems : problems.slice(0, SHOWN)).map((problem) => (
          <ProblemRow key={`${problem.subject.id} ${problem.message}`} problem={problem} />
        ))}
        {problems.length > SHOWN && (
          <Group>
            <Button size="xs" color="gray" onClick={() => setAll(!all)}>
              {all ? "Kamroq ko'rsatish" : `Yana ${problems.length - SHOWN} ta`}
            </Button>
          </Group>
        )}
      </Stack>
    </Paper>
  );
}
