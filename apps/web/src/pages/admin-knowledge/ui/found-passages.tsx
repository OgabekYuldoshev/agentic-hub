import { Divider, Paper, Stack, Text } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { PassageView } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { QueryContent } from "@/shared/ui/query-content";

/** The passages closest in meaning to a question: the very ones an agent would be given for it. */
export function FoundPassages({ knowledgeBaseId, question }: { knowledgeBaseId: string; question: string }) {
  const query = useQuery(
    trpc.knowledge.search.queryOptions(
      { knowledgeBaseId, query: question },
      // Documents change under the same question
      { enabled: question !== "", staleTime: 0, placeholderData: keepPreviousData }
    )
  );

  return (
    <Paper withBorder radius="md" p="md">
      {question === "" ? (
        <Text size="sm" c="dimmed" ta="center">
          Savol yozing: agent javob uchun hujjatlardan qaysi parchalarni olishi ko'rinadi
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
