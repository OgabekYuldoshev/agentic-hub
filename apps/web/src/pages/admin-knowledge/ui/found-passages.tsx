import { Divider, Paper, Stack, Text } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { PassageView } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { QueryContent } from "@/shared/ui/query-content";

interface FoundPassagesProps {
  knowledgeBaseId: string;
  documentId: string;
  question: string;
}

/** The passages of a document closest in meaning to a question. */
export function FoundPassages({ knowledgeBaseId, documentId, question }: FoundPassagesProps) {
  const query = useQuery(
    trpc.knowledge.search.queryOptions(
      { knowledgeBaseId, documentId, query: question },
      // Documents change under the same question
      { enabled: question !== "", staleTime: 0, placeholderData: keepPreviousData }
    )
  );

  return (
    <Paper withBorder radius="md" p="md">
      {question === "" ? (
        <Text size="sm" c="dimmed" ta="center">
          Savol yozing: shu hujjatdan ma'nosi eng yaqin parchalar chiqadi
        </Text>
      ) : (
        <QueryContent query={query}>
          {(passages) =>
            passages.length === 0 ? (
              <Text size="sm" c="dimmed" ta="center">
                Mos parcha topilmadi
              </Text>
            ) : (
              <Stack gap="md" opacity={query.isPlaceholderData ? 0.5 : 1}>
                {passages.map((passage, index) => (
                  <Stack key={passage.id} gap="md">
                    {index > 0 && <Divider />}
                    <PassageView passage={passage} number={index + 1} withScore />
                  </Stack>
                ))}
              </Stack>
            )
          }
        </QueryContent>
      )}
    </Paper>
  );
}
