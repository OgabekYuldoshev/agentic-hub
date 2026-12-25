import type { KnowledgePassage } from "@agentic-hub/contracts";
import { Badge, Group, Popover, ScrollArea, Text, UnstyledButton } from "@mantine/core";

import { PassageView, passageOrigin } from "@/entities/knowledge";

/** The numbers an answer refers to: [1], [2][3], [2, 3]. */
function citedIn(answer: string): Set<number> {
  const groups = answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g);
  return new Set([...groups].flatMap(([, numbers = ""]) => numbers.split(",").map(Number)));
}

/** Where an answer comes from. Each source opens the very passage the model was given. */
export function TurnSources({ sources, answer }: { sources: KnowledgePassage[]; answer: string }) {
  if (sources.length === 0) {
    return (
      <Text size="xs" c="dimmed">
        Hujjatlardan mos parcha topilmadi
      </Text>
    );
  }
  const numbered = sources.map((passage, index) => ({ passage, number: index + 1 }));
  const cited = citedIn(answer);
  const used = numbered.filter(({ number }) => cited.has(number));

  return (
    <Group gap={6}>
      <Text size="xs" c="dimmed">
        {used.length > 0 ? "Manbalar:" : "Javobda manba ko'rsatilmagan. Topilgan parchalar:"}
      </Text>
      {(used.length > 0 ? used : numbered).map(({ passage, number }) => (
        <Popover key={passage.id} width={420} position="top-start" shadow="md" withinPortal>
          <Popover.Target>
            <UnstyledButton aria-label={`Manba ${number}: ${passageOrigin(passage)}`} maw="100%">
              <Badge variant="default" tt="none" fw={500} style={{ cursor: "pointer" }}>
                [{number}] {passageOrigin(passage)}
              </Badge>
            </UnstyledButton>
          </Popover.Target>
          <Popover.Dropdown maw="calc(100vw - 2rem)">
            <ScrollArea.Autosize mah={320}>
              <PassageView passage={passage} number={number} />
            </ScrollArea.Autosize>
          </Popover.Dropdown>
        </Popover>
      ))}
    </Group>
  );
}
