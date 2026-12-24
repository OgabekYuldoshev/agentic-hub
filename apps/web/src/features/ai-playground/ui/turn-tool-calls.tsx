import { Badge, Code, Group, Loader, Popover, ScrollArea, Stack, Text, UnstyledButton } from "@mantine/core";
import { CheckCircleIcon, WarningCircleIcon, WrenchIcon } from "@phosphor-icons/react";

import type { ToolCall } from "../model/use-conversation.ts";

function StateIcon({ result }: ToolCall) {
  if (!result) return <Loader size={12} />;
  return result.ok ? <CheckCircleIcon size={14} /> : <WarningCircleIcon size={14} />;
}

function Part({ title, text }: { title: string; text: string }) {
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {title}
      </Text>
      <Code block style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {text}
      </Code>
    </Stack>
  );
}

/** What an agent asked other systems for an answer. Each call opens with its arguments and what came back. */
export function TurnToolCalls({ calls }: { calls: ToolCall[] }) {
  return (
    <Group gap={6}>
      {calls.map((call) => (
        <Popover key={call.id} width={420} position="top-start" shadow="md" withinPortal>
          <Popover.Target>
            <UnstyledButton aria-label={`Tool: ${call.title}`} maw="100%">
              <Badge
                variant={call.result?.ok === false ? "light" : "default"}
                color="red"
                tt="none"
                fw={500}
                leftSection={<WrenchIcon size={12} />}
                rightSection={<StateIcon {...call} />}
                style={{ cursor: "pointer" }}
              >
                {call.title}
              </Badge>
            </UnstyledButton>
          </Popover.Target>
          <Popover.Dropdown maw="calc(100vw - 2rem)">
            <ScrollArea.Autosize mah={360}>
              <Stack gap="xs">
                <Text size="sm" fw={600}>
                  {call.title}
                  <Text span size="xs" c="dimmed" fw={400}>
                    {[call.serverName, call.result && `${call.result.ms} ms`]
                      .filter(Boolean)
                      .map((part) => ` · ${part}`)}
                  </Text>
                </Text>
                <Part title="Yuborilgan parametrlar" text={JSON.stringify(call.input ?? {}, null, 2)} />
                {call.result ? (
                  <Part title={call.result.ok ? "Qaytgan javob" : "Xatolik"} text={call.result.output} />
                ) : (
                  <Text size="xs" c="dimmed">
                    Javob kelmadi
                  </Text>
                )}
              </Stack>
            </ScrollArea.Autosize>
          </Popover.Dropdown>
        </Popover>
      ))}
    </Group>
  );
}
