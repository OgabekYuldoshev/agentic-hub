import { useState } from "react";
import { AI_PROMPT_MAX } from "@adliya/contracts";
import { Alert, Button, Group, Loader, Paper, Select, Stack, Text, Textarea } from "@mantine/core";
import { PaperPlaneRightIcon, StopIcon, WarningIcon } from "@phosphor-icons/react";

import type { AiModel } from "@/entities/ai-model";

import { type AiTrialRun, useAiTrial } from "../model/use-ai-trial.ts";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function summaryOf({ status, summary }: AiTrialRun): string | null {
  if (status === "stopped") return "To'xtatildi";
  if (!summary) return null;
  const { firstTextMs, totalMs, inputTokens, outputTokens, truncated } = summary;
  return [
    `Jami ${seconds(totalMs)}`,
    firstTextMs !== null && `birinchi so'z ${seconds(firstTextMs)}`,
    inputTokens !== null && `kirish ${inputTokens} token`,
    outputTokens !== null && `chiqish ${outputTokens} token`,
    truncated && "javob token limitida uzildi"
  ]
    .filter(Boolean)
    .join(" · ");
}

function TrialAnswer({ run }: { run: AiTrialRun }) {
  const summary = summaryOf(run);
  const busy = run.status === "waiting" || run.status === "thinking" || run.status === "writing";

  return (
    <Paper withBorder p="md">
      <Stack gap="xs">
        <Group gap="xs">
          <Text fw={600} size="sm">
            {run.modelName}
          </Text>
          {busy && <Loader size={14} />}
          {run.status === "waiting" && (
            <Text size="xs" c="dimmed">
              Javob kutilmoqda…
            </Text>
          )}
          {run.status === "thinking" && (
            <Text size="xs" c="dimmed">
              O'ylamoqda…
            </Text>
          )}
        </Group>
        {run.text && (
          <Text size="sm" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {run.text}
          </Text>
        )}
        {run.status === "done" && !run.text && (
          <Text size="sm" c="dimmed">
            Model matn qaytarmadi
          </Text>
        )}
        {run.error && (
          <Text size="sm" c="red" style={{ overflowWrap: "anywhere" }}>
            {run.error}
          </Text>
        )}
        {summary && (
          <Text size="xs" c="dimmed">
            {summary}
          </Text>
        )}
      </Stack>
    </Paper>
  );
}

/** One question, asked to any of the models in turn: the answers stay below each other to compare. */
export function AiModelTrial({ models, initialId }: { models: AiModel[]; initialId: string }) {
  const usable = models.filter((model) => model.isActive && model.provider.isActive);
  const [modelId, setModelId] = useState(initialId);
  const [prompt, setPrompt] = useState("");
  const { runs, running, start, stop } = useAiTrial();
  const model = usable.find(({ id }) => id === modelId);
  const canSend = model !== undefined && prompt.trim() !== "";

  return (
    <Stack gap="md">
      <Select
        label="Model"
        placeholder="Tanlang"
        data={usable.map(({ id, name }) => ({ value: id, label: name }))}
        value={model?.id ?? null}
        onChange={(id) => id && setModelId(id)}
        allowDeselect={false}
        disabled={running}
      />
      {model?.provider.isExternal && (
        <Alert color="orange" variant="light" icon={<WarningIcon />}>
          Savol tashqi serverga yuboriladi. Maxfiy ma'lumot yozmang.
        </Alert>
      )}
      <Textarea
        label="Savol"
        placeholder="Masalan: Nikohni qayd etish uchun qanday hujjatlar kerak?"
        autosize
        minRows={3}
        maxRows={10}
        maxLength={AI_PROMPT_MAX}
        value={prompt}
        onChange={(event) => setPrompt(event.currentTarget.value)}
      />
      <Group justify="flex-end">
        {running ? (
          <Button color="gray" leftSection={<StopIcon />} onClick={stop}>
            To'xtatish
          </Button>
        ) : (
          <Button
            leftSection={<PaperPlaneRightIcon />}
            disabled={!canSend}
            onClick={() => model && start({ model, prompt })}
          >
            Yuborish
          </Button>
        )}
      </Group>
      {runs.map((run) => (
        <TrialAnswer key={run.key} run={run} />
      ))}
    </Stack>
  );
}
