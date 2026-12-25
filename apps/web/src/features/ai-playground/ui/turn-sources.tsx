import type { KnowledgePassage } from "@agentic-hub/contracts";
import { Accordion, Button, Popover, ScrollArea, Text } from "@mantine/core";
import { BooksIcon } from "@phosphor-icons/react";

import { passageOrigin } from "@/entities/knowledge";

/** The numbers an answer refers to: [1], [2][3], [2, 3]. */
function citedIn(answer: string): Set<number> {
  const groups = answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g);
  return new Set([...groups].flatMap(([, numbers = ""]) => numbers.split(",").map(Number)));
}

/** Where an answer comes from. One button however many there are: each source in it opens the very passage the model was given. */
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

  const isCited = used.length > 0;
  const shown = isCited ? used : numbered;

  return (
    <Popover width={440} position="top-start" shadow="md" withinPortal>
      <Popover.Target>
        <Button
          size="compact-xs"
          color="gray"
          leftSection={<BooksIcon size={14} />}
          style={{ alignSelf: "flex-start" }}
        >
          {isCited ? "Manbalar" : "Topilgan parchalar"}: {shown.length}
        </Button>
      </Popover.Target>
      <Popover.Dropdown maw="calc(100vw - 2rem)" p="xs">
        {!isCited && (
          <Text size="xs" c="dimmed" px="xs" pb={4}>
            Javobda manba ko'rsatilmagan
          </Text>
        )}
        <ScrollArea.Autosize mah={300}>
          {/* A single one has nothing to be chosen from */}
          <Accordion defaultValue={shown.length === 1 ? shown[0]?.passage.id : null} variant="default">
            {shown.map(({ passage, number }) => (
              <Accordion.Item key={passage.id} value={passage.id}>
                <Accordion.Control px="xs">
                  <Text size="sm" truncate="end">
                    [{number}] {passageOrigin(passage)}
                  </Text>
                  {passage.heading && (
                    <Text size="xs" c="dimmed" truncate="end">
                      {passage.heading}
                    </Text>
                  )}
                </Accordion.Control>
                <Accordion.Panel>
                  <Text size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                    {passage.text}
                  </Text>
                </Accordion.Panel>
              </Accordion.Item>
            ))}
          </Accordion>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}
