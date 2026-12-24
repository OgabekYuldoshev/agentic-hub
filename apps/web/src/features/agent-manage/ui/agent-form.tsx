import { AGENT_STATUSES, agentCreateSchema } from "@adliya/contracts";
import { Alert, Button, Select, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { WarningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { AGENT_STATUS_LABELS, type AgentSummary } from "@/entities/agent";

import { type ApiInputs, getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateAgent, useUpdateAgent } from "../model/agent-mutations.ts";
import { AgentModelSelect } from "./agent-model-select.tsx";

const STATUS_OPTIONS = AGENT_STATUSES.map((value) => ({ value, label: AGENT_STATUS_LABELS[value] }));

interface AgentFormProps {
  /** Without it a new agent is made */
  agent?: AgentSummary;
  onDone: () => void;
  onCreated?: (id: string) => void;
}

/** What an agent is, in a drawer; `AgentSettingsForm` has its instructions and roles. */
export function AgentForm({ agent, onDone, onCreated }: AgentFormProps) {
  const create = useCreateAgent();
  const update = useUpdateAgent();
  const form = useForm<ApiInputs["agents"]["create"]>({
    initialValues: {
      name: agent?.name ?? "",
      description: agent?.description ?? "",
      status: agent?.status ?? "DRAFT",
      modelId: agent?.model.id ?? ""
    },
    validate: zodValidator(agentCreateSchema)
  });
  const { data: models = [] } = useQuery(trpc.ai.models.list.queryOptions());
  const isExternal = models.find(({ id }) => id === form.values.modelId)?.provider.isExternal;

  const submit = (values: ApiInputs["agents"]["create"]) => {
    const onError = (failure: unknown) => form.setErrors(getFieldErrors(failure));
    if (agent) return update.mutate({ id: agent.id, ...values }, { onError, onSuccess: onDone });
    return create.mutate(values, { onError, onSuccess: ({ id }) => (onCreated ? onCreated(id) : onDone()) });
  };

  return (
    <SideDrawerForm
      dirty={form.isDirty()}
      onSubmit={form.onSubmit(submit)}
      actions={
        <>
          <Button color="gray" onClick={onDone}>
            Bekor qilish
          </Button>
          <Button
            type="submit"
            loading={create.isPending || update.isPending}
            disabled={agent !== undefined && !form.isDirty()}
          >
            {agent ? "Saqlash" : "Yaratish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <AgentModelSelect internalOnly={agent?.internalOnly ?? false} required {...form.getInputProps("modelId")} />
      {isExternal && (
        <Alert color="orange" variant="light" icon={<WarningIcon />}>
          Bu tashqi model: xodimlarning savollari vazirlik tarmog'idan tashqariga yuboriladi.
        </Alert>
      )}
      <TextInput label="Nomi" placeholder="Masalan, FHDYO yordamchisi" required {...form.getInputProps("name")} />
      <Textarea
        label="Tavsif"
        description="Xodimlar agentni tanlashda shuni ko'radi"
        placeholder="Agent nimada yordam berishini yozing"
        autosize
        minRows={2}
        maxRows={4}
        {...form.getInputProps("description")}
      />
      <Select
        label="Holat"
        description="Xodimlarga faqat faol agent ko'rinadi"
        data={STATUS_OPTIONS}
        allowDeselect={false}
        {...form.getInputProps("status")}
      />
    </SideDrawerForm>
  );
}
