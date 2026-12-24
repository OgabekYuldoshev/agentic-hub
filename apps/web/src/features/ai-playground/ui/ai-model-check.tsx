import { useState } from "react";
import { Alert, Button, Group, Select, Stack, Text } from "@mantine/core";
import { CheckCircleIcon, PlugsConnectedIcon, WarningCircleIcon } from "@phosphor-icons/react";

import type { AiModel } from "@/entities/ai-model";

import { Markdown } from "@/shared/ui/markdown";

import { type ChatTurn, useAiChat } from "../model/use-ai-chat.ts";

const PROMPT = "Salom! O'zingni bir gap bilan tanishtir.";

function CheckResult({ turn }: { turn: ChatTurn }) {
  if (turn.status === "failed") {
    return (
      <Alert color="red" variant="light" icon={<WarningCircleIcon />} title="Model ishlamayapti">
        {turn.error}
      </Alert>
    );
  }
  if (turn.status !== "done") {
    return (
      <Text size="sm" c="dimmed" role="status">
        Javob kutilmoqda. Model xotiraga yuklanayotgan bo'lsa, biroz vaqt ketadi…
      </Text>
    );
  }
  const seconds = turn.summary && (turn.summary.totalMs / 1000).toFixed(1);
  return (
    <Alert color="teal" variant="light" icon={<CheckCircleIcon />} title={`Model ishlayapti · ${seconds} s`}>
      {turn.answer.trim() ? <Markdown text={turn.answer} /> : "Server javob berdi, lekin matn qaytmadi"}
    </Alert>
  );
}

/** Does the model answer at all? One fixed question; leaving stops it. For a real conversation see `AiPlayground`. */
export function AiModelCheck({ models }: { models: AiModel[] }) {
  const usable = models.filter((model) => model.isActive && model.provider.isActive);
  const [modelId, setModelId] = useState<string | null>(null);
  const { turns, running, ask, retry, clear } = useAiChat();
  const model = usable.find(({ id }) => id === modelId);
  const turn = turns.at(-1);

  return (
    <Stack gap="md">
      <Select
        label="Model"
        placeholder="Modelni tanlang"
        data={usable.map(({ id, name }) => ({ value: id, label: name }))}
        value={model?.id ?? null}
        onChange={(id) => {
          setModelId(id);
          clear();
        }}
        allowDeselect={false}
        nothingFoundMessage="Faol model yo'q"
        disabled={running}
      />
      <Group justify="flex-end">
        <Button
          leftSection={<PlugsConnectedIcon />}
          disabled={!model}
          loading={running}
          // Again: in place of the last answer, so the question is always asked afresh
          onClick={() => model && (turn ? retry(model) : ask(model, PROMPT))}
        >
          Tekshirish
        </Button>
      </Group>
      {turn && <CheckResult turn={turn} />}
    </Stack>
  );
}
