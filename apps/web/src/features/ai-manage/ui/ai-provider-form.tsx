import { useRef } from "react";
import {
  AI_PROVIDER_KINDS,
  type AiProviderKind,
  aiProviderCreateSchema,
  aiProviderUpdateSchema
} from "@adliya/contracts";
import { Button, PasswordInput, Select, Switch, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";

import { AI_PROVIDER_KIND_LABELS, type AiProvider } from "@/entities/ai-model";

import { getFieldErrors } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { isLocalAddress } from "../lib/is-local-address.ts";
import { useCreateAiProvider, useUpdateAiProvider } from "../model/ai-mutations.ts";

const KIND_OPTIONS = AI_PROVIDER_KINDS.map((value) => ({ value, label: AI_PROVIDER_KIND_LABELS[value] }));

interface ProviderValues {
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  apiKey: string;
  removeKey: boolean;
  isExternal: boolean;
  isActive: boolean;
}

/** `undefined` keeps the saved key: the form never sees it, so an empty input alone says nothing. */
const updateOf = (id: string, { apiKey, removeKey, ...values }: ProviderValues) => ({
  id,
  ...values,
  apiKey: removeKey ? "" : apiKey.trim() || undefined
});

/** Without `provider` adds a new one. */
export function AiProviderForm({ provider, onDone }: { provider?: AiProvider; onDone: () => void }) {
  const create = useCreateAiProvider();
  const update = useUpdateAiProvider();
  const locationChosen = useRef(provider !== undefined);
  const form = useForm<ProviderValues>({
    initialValues: {
      name: provider?.name ?? "",
      kind: provider?.kind ?? "openai-compatible",
      baseUrl: provider?.baseUrl ?? "",
      apiKey: "",
      removeKey: false,
      // Until the address says otherwise, the careful answer
      isExternal: provider?.isExternal ?? true,
      isActive: provider?.isActive ?? true
    },
    validate: (values) =>
      provider
        ? zodValidator(aiProviderUpdateSchema)(updateOf(provider.id, values))
        : zodValidator(aiProviderCreateSchema)(values)
  });
  const { kind, removeKey } = form.values;
  const isClaude = kind === "anthropic";

  const submit = (values: ProviderValues) => {
    const callbacks = {
      onSuccess: onDone,
      onError: (failure: unknown) => form.setErrors(getFieldErrors(failure))
    };
    if (provider) return update.mutate(updateOf(provider.id, values), callbacks);
    const { removeKey: _, ...input } = values;
    return create.mutate(input, callbacks);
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
            disabled={provider !== undefined && !form.isDirty()}
          >
            {provider ? "Saqlash" : "Qo'shish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <Select
        label="Turi"
        description="Ollama, vLLM va LM Studio OpenAI-mos server hisoblanadi"
        data={KIND_OPTIONS}
        allowDeselect={false}
        disabled={provider !== undefined}
        {...form.getInputProps("kind")}
      />
      <TextInput label="Nomi" placeholder="Masalan, Lokal Ollama" required {...form.getInputProps("name")} />
      <TextInput
        label="Server manzili"
        placeholder={isClaude ? "https://api.anthropic.com/v1" : "http://localhost:11434/v1"}
        description={isClaude ? "Bo'sh qolsa, Anthropic'ning o'z manzili ishlatiladi" : undefined}
        required={!isClaude}
        {...form.getInputProps("baseUrl")}
        onChange={(event) => {
          const baseUrl = event.currentTarget.value;
          form.setFieldValue("baseUrl", baseUrl);
          if (!locationChosen.current) form.setFieldValue("isExternal", !isLocalAddress(baseUrl));
        }}
      />
      <PasswordInput
        label="API kalit"
        placeholder={provider?.hasKey ? "Saqlangan. O'zgartirish uchun yangisini kiriting" : undefined}
        description={isClaude ? undefined : "Lokal serverda odatda kerak emas"}
        required={isClaude && !provider?.hasKey}
        disabled={removeKey}
        autoComplete="off"
        {...form.getInputProps("apiKey")}
      />
      {provider?.hasKey && !isClaude && (
        <Switch label="Saqlangan kalitni o'chirish" {...form.getInputProps("removeKey", { type: "checkbox" })} />
      )}
      <Switch
        label="Tashqi server"
        description="Yuborilgan ma'lumot vazirlik tarmog'idan tashqariga chiqadi"
        {...form.getInputProps("isExternal", { type: "checkbox" })}
        checked={isClaude || form.values.isExternal}
        disabled={isClaude}
        onChange={(event) => {
          locationChosen.current = true;
          form.setFieldValue("isExternal", event.currentTarget.checked);
        }}
      />
      <Switch
        label="Faol"
        description="O'chirilsa, undagi barcha modellar ishlamaydi"
        {...form.getInputProps("isActive", { type: "checkbox" })}
      />
    </SideDrawerForm>
  );
}
