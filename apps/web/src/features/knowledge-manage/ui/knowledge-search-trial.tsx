import { type FormEvent, useState } from "react";
import { KNOWLEDGE_QUERY_MAX } from "@adliya/contracts";
import { Button, Divider, Group, Stack, Text, TextInput } from "@mantine/core";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { PassageView } from "@/entities/knowledge";

import { trpc } from "@/shared/api";
import { QueryContent } from "@/shared/ui/query-content";
import { SectionCard } from "@/shared/ui/section-layout";

/** Shows what an agent would be given for a question: a wrong answer often starts with a wrong passage. */
export function KnowledgeSearchTrial({ knowledgeBaseId }: { knowledgeBaseId: string }) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const query = useQuery(
    // Documents change under the same question
    trpc.knowledge.search.queryOptions({ knowledgeBaseId, query: asked }, { enabled: asked !== "", staleTime: 0 })
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = text.trim();
    if (!next) return;
    if (next === asked) void query.refetch();
    else setAsked(next);
  };

  return (
    <SectionCard
      title="Qidiruvni sinash"
      description="Agent shu savolga javob berishdan oldin hujjatlardan qaysi parchalarni olishini ko'rsatadi"
    >
      <form onSubmit={submit}>
        <Group gap="sm" wrap="nowrap">
          <TextInput
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            placeholder="Masalan, nikoh yoshi necha yosh?"
            aria-label="Savol"
            maxLength={KNOWLEDGE_QUERY_MAX}
            flex={1}
          />
          <Button
            type="submit"
            leftSection={<MagnifyingGlassIcon />}
            loading={query.isFetching}
            disabled={text.trim() === ""}
          >
            Qidirish
          </Button>
        </Group>
      </form>
      {asked !== "" && (
        <QueryContent query={query}>
          {(passages) =>
            passages.length === 0 ? (
              <Text size="sm" c="dimmed">
                Mos parcha topilmadi. Hujjatlar "Tayyor" holatida ekanini tekshiring.
              </Text>
            ) : (
              <Stack gap="md">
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
    </SectionCard>
  );
}
