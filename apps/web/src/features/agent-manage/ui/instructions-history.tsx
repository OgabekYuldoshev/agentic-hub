import { useState } from "react";
import { ActionIcon, Badge, Button, Group, Modal, Paper, ScrollArea, Stack, Text, Tooltip } from "@mantine/core";
import { ArrowCounterClockwiseIcon, ArrowsOutSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";

import { type ApiOutputs, trpc } from "@/shared/api";
import { QueryContent } from "@/shared/ui/query-content";
import { useDialogOverDrawer } from "@/shared/ui/side-drawer";

type Version = ApiOutputs["agents"]["history"][number];

const originOf = ({ authorLabel, createdAt }: Version) =>
  `${authorLabel} · ${dayjs(createdAt).format("DD.MM.YYYY HH:mm")}`;

interface InstructionsHistoryProps {
  agentId: string;
  /** Puts an old text into the form; without it the history is only for reading */
  onUse?: (instructions: string) => void;
}

/** Every text the agent has worked by, newest first: its beginning in the list, all of it in a dialog. */
export function InstructionsHistory({ agentId, onUse }: InstructionsHistoryProps) {
  const query = useQuery(trpc.agents.history.queryOptions({ id: agentId }));
  // The version stays while the dialog fades out
  const [shown, setShown] = useState<Version | null>(null);
  const [opened, setOpened] = useState(false);
  useDialogOverDrawer(opened);
  const isCurrent = (version: Version) => version.version === query.data?.[0]?.version;

  return (
    <QueryContent query={query}>
      {(versions) => (
        <Stack gap="xs">
          {versions.length === 0 && (
            <Text size="sm" c="dimmed">
              Ko'rsatma hali yozilmagan
            </Text>
          )}
          {versions.map((version) => (
            <Paper key={version.version} withBorder px="sm" py="xs">
              <Group justify="space-between" gap="xs" wrap="nowrap">
                <Group gap="xs">
                  <Text fw={600} size="sm">
                    {version.version}-versiya
                  </Text>
                  {isCurrent(version) && (
                    <Badge size="sm" variant="light">
                      Hozirgi
                    </Badge>
                  )}
                  <Text size="xs" c="dimmed">
                    {originOf(version)}
                  </Text>
                </Group>
                <Group gap={4} wrap="nowrap">
                  {onUse && !isCurrent(version) && (
                    <Tooltip label="Formaga qo'yish">
                      <ActionIcon
                        color="gray"
                        aria-label={`Formaga qo'yish: ${version.version}-versiya`}
                        onClick={() => onUse(version.instructions)}
                      >
                        <ArrowCounterClockwiseIcon />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  <Tooltip label="To'liq ko'rish">
                    <ActionIcon
                      color="gray"
                      aria-label={`To'liq ko'rish: ${version.version}-versiya`}
                      onClick={() => {
                        setShown(version);
                        setOpened(true);
                      }}
                    >
                      <ArrowsOutSimpleIcon />
                    </ActionIcon>
                  </Tooltip>
                </Group>
              </Group>
              <Text size="xs" c="dimmed" lineClamp={2} mt={4} style={{ overflowWrap: "anywhere" }}>
                {version.instructions}
              </Text>
            </Paper>
          ))}
          <Modal
            opened={opened}
            onClose={() => setOpened(false)}
            centered
            size="xl"
            title={shown && `${shown.version}-versiya`}
            scrollAreaComponent={ScrollArea.Autosize}
          >
            {shown && (
              <Stack gap="md">
                <Text size="xs" c="dimmed">
                  {originOf(shown)}
                </Text>
                <Text size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                  {shown.instructions}
                </Text>
                {onUse && !isCurrent(shown) && (
                  <Group justify="flex-end">
                    <Button leftSection={<ArrowCounterClockwiseIcon />} onClick={() => onUse(shown.instructions)}>
                      Formaga qo'yish
                    </Button>
                  </Group>
                )}
              </Stack>
            )}
          </Modal>
        </Stack>
      )}
    </QueryContent>
  );
}
