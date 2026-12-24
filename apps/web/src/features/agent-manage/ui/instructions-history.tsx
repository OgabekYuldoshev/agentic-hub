import { Badge, Button, Group, Paper, Spoiler, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { trpc } from "@/shared/api";
import { QueryContent } from "@/shared/ui/query-content";

interface InstructionsHistoryProps {
  agentId: string;
  /** Puts an old text into the form; without it the history is only for reading */
  onUse?: (instructions: string) => void;
}

/** Every text the agent has worked by, newest first. */
export function InstructionsHistory({ agentId, onUse }: InstructionsHistoryProps) {
  const query = useQuery(trpc.agents.history.queryOptions({ id: agentId }));

  return (
    <QueryContent query={query}>
      {(versions) => (
        <Stack gap="sm">
          {versions.length === 0 && (
            <Text size="sm" c="dimmed">
              Ko'rsatma hali yozilmagan
            </Text>
          )}
          {versions.map(({ version, instructions, authorLabel, createdAt }, index) => (
            <Paper key={version} withBorder p="md">
              <Stack gap="xs">
                <Group justify="space-between" gap="xs">
                  <Group gap="xs">
                    <Text fw={600} size="sm">
                      {version}-versiya
                    </Text>
                    {index === 0 && <Badge variant="light">Hozirgi</Badge>}
                  </Group>
                  {index > 0 && onUse && (
                    <Button size="xs" color="gray" onClick={() => onUse(instructions)}>
                      Formaga qo'yish
                    </Button>
                  )}
                </Group>
                <Text size="xs" c="dimmed">
                  {authorLabel} · {dayjs(createdAt).format("DD.MM.YYYY HH:mm")}
                </Text>
                <Spoiler maxHeight={120} showLabel="To'liq ko'rsatish" hideLabel="Yig'ish">
                  <Text size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                    {instructions}
                  </Text>
                </Spoiler>
              </Stack>
            </Paper>
          ))}
        </Stack>
      )}
    </QueryContent>
  );
}
