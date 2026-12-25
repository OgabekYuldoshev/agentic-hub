import {
  INTEGRATION_REQUESTS_PER_MINUTE,
  INTEGRATION_TOKENS_PER_DAY,
  integrationCreateSchema
} from "@agentic-hub/contracts";
import { Button, NumberInput, SimpleGrid, Switch, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";

import type { Integration } from "@/entities/integration";

import { getFieldErrors } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateIntegration, useUpdateIntegration } from "../model/integration-mutations.ts";

interface IntegrationValues {
  name: string;
  description: string;
  isActive: boolean;
  /** Mantine's number inputs hold "" when empty */
  requestsPerMinute: number | string;
  tokensPerDay: number | string;
  actsForUsers: boolean;
}

const toInput = ({ requestsPerMinute, tokensPerDay, ...values }: IntegrationValues) => ({
  ...values,
  requestsPerMinute: requestsPerMinute === "" ? Number.NaN : Number(requestsPerMinute),
  tokensPerDay: tokensPerDay === "" ? null : Number(tokensPerDay)
});

const validate = zodValidator(integrationCreateSchema);

interface IntegrationFormProps {
  /** Without it a new one is added */
  integration?: Integration;
  onDone: () => void;
  onCreated?: (integration: Integration) => void;
}

export function IntegrationForm({ integration, onDone, onCreated }: IntegrationFormProps) {
  const create = useCreateIntegration();
  const update = useUpdateIntegration();
  const form = useForm<IntegrationValues>({
    initialValues: {
      name: integration?.name ?? "",
      description: integration?.description ?? "",
      isActive: integration?.isActive ?? true,
      requestsPerMinute: integration?.requestsPerMinute ?? INTEGRATION_REQUESTS_PER_MINUTE.default,
      tokensPerDay: integration?.tokensPerDay ?? "",
      actsForUsers: integration?.actsForUsers ?? false
    },
    validate: (values) => validate(toInput(values))
  });

  const submit = (values: IntegrationValues) => {
    const onError = (failure: unknown) => form.setErrors(getFieldErrors(failure));
    if (integration) return update.mutate({ id: integration.id, ...toInput(values) }, { onSuccess: onDone, onError });
    return create.mutate(toInput(values), {
      onSuccess: (created) => {
        onDone();
        onCreated?.(created);
      },
      onError
    });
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
            disabled={integration !== undefined && !form.isDirty()}
          >
            {integration ? "Saqlash" : "Qo'shish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <TextInput
        label="Tizim nomi"
        placeholder="Masalan, Litsenziya portali"
        required
        {...form.getInputProps("name")}
      />
      <Textarea
        label="Izoh"
        placeholder="Nima uchun ishlatiladi, kim javobgar"
        autosize
        minRows={2}
        maxRows={5}
        {...form.getInputProps("description")}
      />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <NumberInput
          label="Daqiqada so'rovlar"
          required
          min={INTEGRATION_REQUESTS_PER_MINUTE.min}
          max={INTEGRATION_REQUESTS_PER_MINUTE.max}
          clampBehavior="none"
          allowDecimal={false}
          {...form.getInputProps("requestsPerMinute")}
        />
        <NumberInput
          label="Kunlik token"
          placeholder="Cheklanmagan"
          min={INTEGRATION_TOKENS_PER_DAY.min}
          clampBehavior="none"
          allowDecimal={false}
          thousandSeparator=" "
          step={10_000}
          {...form.getInputProps("tokensPerDay")}
        />
      </SimpleGrid>
      <Switch
        label="Foydalanuvchi nomidan so'raydi"
        description="Tizim savol bilan foydalanuvchi ID sini yuboradi, toollar unga o'sha odamning ma'lumotini ko'rsatadi. Faqat foydalanuvchini o'zi tekshiradigan ishonchli tizimga yoqing"
        {...form.getInputProps("actsForUsers", { type: "checkbox" })}
      />
      <Switch
        label="Faol"
        description="O'chirilsa, barcha kalitlari darhol ishlamay qoladi"
        {...form.getInputProps("isActive", { type: "checkbox" })}
      />
    </SideDrawerForm>
  );
}
