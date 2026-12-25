import type { KnowledgePassage } from "@agentic-hub/contracts";
import { Group, Stack, Text } from "@mantine/core";

/** "Oila kodeksi.pdf, 12-bet" */
export const passageOrigin = ({ documentName, page }: Pick<KnowledgePassage, "documentName" | "page">) =>
  page === null ? documentName : `${documentName}, ${page}-bet`;

interface PassageViewProps {
  passage: KnowledgePassage;
  /** Its place among the found ones; answers refer to it as [1] */
  number: number;
  /** For whoever tunes the search */
  withScore?: boolean;
}

/** A piece of a document as it was found: where it is from and what it says. */
export function PassageView({ passage, number, withScore = false }: PassageViewProps) {
  return (
    <Stack gap={4}>
      <Group justify="space-between" gap="sm" wrap="nowrap" align="flex-start">
        <Text size="sm" fw={600} style={{ overflowWrap: "anywhere" }}>
          [{number}] {passageOrigin(passage)}
        </Text>
        {withScore && (
          <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
            yaqinlik {passage.score.toFixed(2)}
          </Text>
        )}
      </Group>
      {passage.heading && (
        <Text size="xs" c="dimmed">
          {passage.heading}
        </Text>
      )}
      <Text size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {passage.text}
      </Text>
    </Stack>
  );
}
