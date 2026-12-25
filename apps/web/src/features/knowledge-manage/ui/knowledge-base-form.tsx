import { knowledgeBaseCreateSchema } from "@agentic-hub/contracts";
import { Button, Switch, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";

import type { KnowledgeBase } from "@/entities/knowledge";

import { type ApiInputs, getFieldErrors } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateKnowledgeBase, useUpdateKnowledgeBase } from "../model/knowledge-mutations.ts";

type Values = ApiInputs["knowledge"]["bases"]["create"];

interface KnowledgeBaseFormProps {
  /** Without it a new base is made */
  base?: KnowledgeBase;
  onDone: () => void;
  onCreated?: (id: string) => void;
}

export function KnowledgeBaseForm({ base, onDone, onCreated }: KnowledgeBaseFormProps) {
  const create = useCreateKnowledgeBase();
  const update = useUpdateKnowledgeBase();
  const form = useForm<Values>({
    initialValues: {
      name: base?.name ?? "",
      description: base?.description ?? "",
      internalOnly: base?.internalOnly ?? true
    },
    validate: zodValidator(knowledgeBaseCreateSchema)
  });

  const submit = (values: Values) => {
    const onError = (failure: unknown) => form.setErrors(getFieldErrors(failure));
    if (base) return update.mutate({ id: base.id, ...values }, { onError, onSuccess: onDone });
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
            disabled={base !== undefined && !form.isDirty()}
          >
            {base ? "Saqlash" : "Yaratish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <TextInput
        label="Nomi"
        placeholder="Masalan, Oila qonunchiligi"
        required
        data-autofocus
        {...form.getInputProps("name")}
      />
      <Textarea
        label="Tavsif"
        placeholder="Bazada qanday hujjatlar borligini yozing"
        autosize
        minRows={2}
        maxRows={4}
        {...form.getInputProps("description")}
      />
      <Switch
        label="Faqat ichki"
        description="Hujjatlar vazirlik tarmog'idan chiqmaydi: bazani faqat ichki modelda ishlaydigan agentlarga ulash mumkin"
        {...form.getInputProps("internalOnly", { type: "checkbox" })}
      />
    </SideDrawerForm>
  );
}
