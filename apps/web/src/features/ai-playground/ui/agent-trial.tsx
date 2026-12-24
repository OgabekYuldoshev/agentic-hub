import { ActionIcon, Alert, Group, Paper, Text, Tooltip } from "@mantine/core";
import { NotePencilIcon, RobotIcon, WarningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { type ApiInputs, STREAMED, trpc, trpcClient } from "@/shared/api";

import { type Answerer, useConversation } from "../model/use-conversation.ts";
import classes from "./chat.module.scss";
import { Chat } from "./chat.tsx";

type AgentDraft = Omit<ApiInputs["agents"]["try"], "history" | "prompt">;

/** A chat with an agent as its form stands now, saved or not. Each question takes the newest text of the form. */
export function AgentTrial({ name, draft }: { name: string; draft: AgentDraft }) {
  const conversation = useConversation();
  const { data: models = [] } = useQuery(trpc.ai.models.list.queryOptions());
  const model = models.find(({ id }) => id === draft.modelId);

  const answerer: Answerer | null =
    model && draft.instructions.trim()
      ? {
          name: `${name} · ${model.name}`,
          ask: (question, signal) =>
            trpcClient.agents.try.mutate({ ...draft, ...question }, { signal, context: STREAMED })
        }
      : null;

  return (
    <Paper className={classes.root}>
      <Group justify="space-between" gap="sm" wrap="nowrap" className={classes.toolbar}>
        <Group gap="xs" wrap="nowrap" miw={0}>
          <RobotIcon size={18} className={classes.agentIcon} />
          <Text size="sm" fw={600} truncate="end">
            {name}
          </Text>
          {model && (
            <Text size="xs" c="dimmed" className={classes.modelName}>
              {model.name}
            </Text>
          )}
        </Group>
        <Tooltip label="Yangi suhbat">
          <ActionIcon
            variant="subtle"
            color="gray"
            aria-label="Yangi suhbat"
            disabled={conversation.turns.length === 0}
            onClick={conversation.clear}
          >
            <NotePencilIcon size={18} />
          </ActionIcon>
        </Tooltip>
      </Group>
      {model?.provider.isExternal && !draft.internalOnly && (
        <Alert color="orange" variant="light" radius={0} py={6} icon={<WarningIcon />}>
          {[
            "Savol, ko'rsatma",
            draft.knowledgeBaseIds.length > 0 && "hujjatlardan topilgan parchalar",
            draft.toolIds.length > 0 && "toollar qaytargan ma'lumot"
          ]
            .filter(Boolean)
            .join(", ")}{" "}
          tashqi serverga yuboriladi. Maxfiy ma'lumot yozmang.
        </Alert>
      )}
      <Chat
        conversation={conversation}
        answerer={answerer}
        title="Agentni sinab ko'ring"
        text={answerer ? "Formadagi hozirgi matn bilan javob beradi, saqlash shart emas" : "Avval ko'rsatma yozing"}
      />
    </Paper>
  );
}
