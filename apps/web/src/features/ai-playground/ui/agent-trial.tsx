import { Alert, Button, Group, Paper, Text } from "@mantine/core";
import { NotePencilIcon, WarningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { type ApiInputs, STREAMED, trpc, trpcClient } from "@/shared/api";

import { type Answerer, useConversation } from "../model/use-conversation.ts";
import classes from "./chat.module.scss";
import { Chat } from "./chat.tsx";

type AgentDraft = Pick<ApiInputs["agents"]["try"], "modelId" | "instructions" | "internalOnly" | "maxOutputTokens">;

/** A chat with an agent as its form stands now, saved or not. Each question takes the newest text of the form. */
export function AgentTrial({ name, draft }: { name: string; draft: AgentDraft }) {
  const conversation = useConversation();
  const { data: models = [] } = useQuery(trpc.ai.models.list.queryOptions());
  const model = models.find(({ id }) => id === draft.modelId);
  const { modelId, instructions, internalOnly, maxOutputTokens } = draft;

  const answerer: Answerer | null =
    model && instructions.trim()
      ? {
          name: `${name || "Agent"} · ${model.name}`,
          ask: (question, signal) =>
            trpcClient.agents.try.mutate(
              { modelId, instructions, internalOnly, maxOutputTokens, ...question },
              { signal, context: STREAMED }
            )
        }
      : null;

  return (
    <Paper className={classes.root}>
      <Group justify="space-between" gap="sm" p="sm" className={classes.toolbar}>
        <Text fw={600}>Sinash</Text>
        <Button
          size="xs"
          color="gray"
          leftSection={<NotePencilIcon />}
          disabled={conversation.turns.length === 0}
          onClick={conversation.clear}
        >
          Yangi suhbat
        </Button>
      </Group>
      {model?.provider.isExternal && !internalOnly && (
        <Alert color="orange" variant="light" radius={0} py="xs" icon={<WarningIcon />}>
          Savol va ko'rsatma tashqi serverga yuboriladi. Maxfiy ma'lumot yozmang.
        </Alert>
      )}
      <Chat
        conversation={conversation}
        answerer={answerer}
        title="Agentni sinab ko'ring"
        text={
          answerer
            ? "Formadagi hozirgi matn bilan javob beradi, saqlash shart emas"
            : "Avval ko'rsatma yozing va model tanlang"
        }
      />
    </Paper>
  );
}
