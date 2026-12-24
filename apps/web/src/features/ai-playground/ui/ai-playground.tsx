import { Alert, Button, Group, Select, Text } from "@mantine/core";
import { NotePencilIcon, WarningIcon } from "@phosphor-icons/react";

import { AiLocationBadge, type AiModel } from "@/entities/ai-model";

import type { AiChat } from "../model/use-ai-chat.ts";
import classes from "./ai-playground.module.scss";
import { ChatComposer } from "./chat-composer.tsx";
import { ChatLog } from "./chat-log.tsx";
import { InstructionsButton } from "./instructions-button.tsx";

/** A chat with any of the switched-on models. Fills the height of its flex column. */
export function AiPlayground({ models, chat }: { models: AiModel[]; chat: AiChat }) {
  const usable = models.filter((model) => model.isActive && model.provider.isActive);
  const { turns, running, modelId, setModelId, instructions, setInstructions, ask, retry, stop, clear } = chat;
  // Nothing goes outside unless an external model is chosen, so a local one comes first
  const model =
    usable.find(({ id }) => id === modelId) ?? usable.find(({ provider }) => !provider.isExternal) ?? usable[0];

  if (!model) {
    return (
      <div className={classes.empty}>
        <Text c="dimmed" ta="center">
          Sinash uchun faol model yo'q. Avval «Ulanishlar» va «Modellar» bo'limlarida model qo'shing.
        </Text>
      </div>
    );
  }

  return (
    <div className={classes.root}>
      <Group justify="space-between" gap="sm" p="sm" className={classes.toolbar}>
        <Group gap="sm" wrap="nowrap" className={classes.model}>
          <Select
            aria-label="Model"
            data={usable.map(({ id, name }) => ({ value: id, label: name }))}
            value={model.id}
            onChange={(id) => setModelId(id)}
            allowDeselect={false}
            searchable
            nothingFoundMessage="Model topilmadi"
            disabled={running}
            flex={1}
          />
          <AiLocationBadge isExternal={model.provider.isExternal} />
        </Group>
        <Group gap="xs">
          <InstructionsButton value={instructions} onChange={setInstructions} />
          <Button color="gray" leftSection={<NotePencilIcon />} disabled={turns.length === 0} onClick={clear}>
            Yangi suhbat
          </Button>
        </Group>
      </Group>
      {model.provider.isExternal && (
        <Alert color="orange" variant="light" radius={0} py="xs" icon={<WarningIcon />}>
          Savol, ko'rsatma va suhbatning oldingi xabarlari tashqi serverga yuboriladi. Maxfiy ma'lumot yozmang.
        </Alert>
      )}
      <ChatLog
        turns={turns}
        running={running}
        onRetry={() => retry(model)}
        onSuggest={(prompt) => ask(model, prompt)}
      />
      <ChatComposer running={running} onSend={(prompt) => ask(model, prompt)} onStop={stop} />
    </div>
  );
}
