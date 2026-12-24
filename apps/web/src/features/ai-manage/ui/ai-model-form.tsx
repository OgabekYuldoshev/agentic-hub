import { useRef } from "react";
import { aiModelCreateSchema } from "@adliya/contracts";
import { Autocomplete, Button, NumberInput, Select, Switch, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useQuery } from "@tanstack/react-query";

import type { AiModel } from "@/entities/ai-model";

import { getErrorMessage, getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateAiModel, useUpdateAiModel } from "../model/ai-mutations.ts";

interface ModelValues {
  providerId: string;
  modelId: string;
  name: string;
  /** Mantine's number input holds "" when empty */
  contextWindow: number | string;
  supportsTools: boolean;
  supportsVision: boolean;
  isActive: boolean;
}

const toInput = ({ contextWindow, ...values }: ModelValues) => ({
  ...values,
  contextWindow: contextWindow === "" ? null : Number(contextWindow)
});

/** Without `model` adds a new one. */
export function AiModelForm({ model, onDone }: { model?: AiModel; onDone: () => void }) {
  const create = useCreateAiModel();
  const update = useUpdateAiModel();
  const nameEdited = useRef(model !== undefined);
  const form = useForm<ModelValues>({
    initialValues: {
      providerId: model?.provider.id ?? "",
      modelId: model?.modelId ?? "",
      name: model?.name ?? "",
      contextWindow: model?.contextWindow ?? "",
      supportsTools: model?.supportsTools ?? false,
      supportsVision: model?.supportsVision ?? false,
      isActive: model?.isActive ?? true
    },
    validate: (values) => zodValidator(aiModelCreateSchema)(toInput(values))
  });
  const { providerId } = form.values;

  const { data: providers = [] } = useQuery(trpc.ai.providers.list.queryOptions());
  const available = useQuery({
    ...trpc.ai.providers.availableModels.queryOptions({ id: providerId }),
    enabled: providerId !== "",
    retry: false
  });

  const submit = (values: ModelValues) => {
    const callbacks = {
      onSuccess: onDone,
      onError: (failure: unknown) => form.setErrors(getFieldErrors(failure))
    };
    const { providerId: chosen, ...details } = toInput(values);
    if (model) return update.mutate({ id: model.id, ...details }, callbacks);
    return create.mutate({ providerId: chosen, ...details }, callbacks);
  };

  let modelHint = "Avval ulanishni tanlang";
  if (available.isFetching) modelHint = "Modellar ro'yxati olinmoqda…";
  else if (available.error) modelHint = `${getErrorMessage(available.error)}. Nomini qo'lda yozish mumkin`;
  else if (available.data) modelHint = `Serverda ${available.data.length} ta model bor`;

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
            disabled={model !== undefined && !form.isDirty()}
          >
            {model ? "Saqlash" : "Qo'shish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <Select
        label="Ulanish"
        placeholder="Tanlang"
        data={providers.map(({ id, name }) => ({ value: id, label: name }))}
        required
        allowDeselect={false}
        disabled={model !== undefined}
        {...form.getInputProps("providerId")}
      />
      <Autocomplete
        label="Model"
        placeholder="Masalan, qwen3.5:9b"
        description={modelHint}
        required
        // The same name twice would break the list
        data={[...new Set(available.data)]}
        maxDropdownHeight={260}
        {...form.getInputProps("modelId")}
        onChange={(modelId) => {
          form.setFieldValue("modelId", modelId);
          if (!nameEdited.current) form.setFieldValue("name", modelId);
        }}
      />
      <TextInput
        label="Ko'rinadigan nomi"
        placeholder="Masalan, Tezkor lokal"
        required
        {...form.getInputProps("name")}
        onChange={(event) => {
          nameEdited.current = event.currentTarget.value !== "";
          form.setFieldValue("name", event.currentTarget.value);
        }}
      />
      <NumberInput
        label="Kontekst hajmi (token)"
        placeholder="Noma'lum bo'lsa, bo'sh qoldiring"
        min={1}
        allowDecimal={false}
        allowNegative={false}
        thousandSeparator=" "
        {...form.getInputProps("contextWindow")}
      />
      <Switch
        label="Tool chaqira oladi"
        description="Bilim bazasi va MCP bilan ishlaydigan agentlar uchun kerak"
        {...form.getInputProps("supportsTools", { type: "checkbox" })}
      />
      <Switch label="Rasmni tushunadi" {...form.getInputProps("supportsVision", { type: "checkbox" })} />
      <Switch label="Faol" {...form.getInputProps("isActive", { type: "checkbox" })} />
    </SideDrawerForm>
  );
}
