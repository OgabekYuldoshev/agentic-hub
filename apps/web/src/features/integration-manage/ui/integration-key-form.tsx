import { INTEGRATION_KEY_DAYS, integrationKeyCreateSchema } from "@agentic-hub/contracts";
import { ActionIcon, Alert, Button, CopyButton, Select, Stack, Text, TextInput, Tooltip } from "@mantine/core";
import { useForm } from "@mantine/form";
import { CheckIcon, CopyIcon, KeyIcon } from "@phosphor-icons/react";

import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateIntegrationKey } from "../model/integration-mutations.ts";

const FOREVER = "forever";
const DAYS_OPTIONS = [
  ...INTEGRATION_KEY_DAYS.map((days) => ({ value: String(days), label: `${days} kun` })),
  { value: FOREVER, label: "Muddatsiz" }
];

interface KeyValues {
  name: string;
  days: string;
}

/** A new key and, once it exists, the only sight of it. */
export function IntegrationKeyForm({ integrationId, onDone }: { integrationId: string; onDone: () => void }) {
  const create = useCreateIntegrationKey();
  const toInput = ({ name, days }: KeyValues) => ({
    integrationId,
    name,
    days: INTEGRATION_KEY_DAYS.find((known) => String(known) === days) ?? null
  });
  const form = useForm<KeyValues>({
    initialValues: { name: "", days: "365" },
    validate: (values) => zodValidator(integrationKeyCreateSchema)(toInput(values))
  });

  if (create.data) {
    const { key } = create.data;
    return (
      <Stack gap="md">
        <Alert color="orange" icon={<KeyIcon />} title="Kalitni hozir ko'chirib oling">
          U faqat shu yerda bir marta ko'rsatiladi. Yo'qolsa, yangisini yarating.
        </Alert>
        <TextInput
          label="API kalit"
          value={key}
          readOnly
          styles={{ input: { fontFamily: "monospace" } }}
          onFocus={(event) => event.currentTarget.select()}
          rightSection={
            <CopyButton value={key}>
              {({ copied, copy }) => (
                <Tooltip label={copied ? "Nusxalandi" : "Nusxalash"}>
                  <ActionIcon variant="subtle" aria-label="Kalitni nusxalash" onClick={copy}>
                    {copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
                  </ActionIcon>
                </Tooltip>
              )}
            </CopyButton>
          }
        />
        <Text size="sm" c="dimmed">
          Kalit tizimning serverida saqlanadi. Brauzer yoki mobil ilova kodiga yozilmaydi, chatda yuborilmaydi.
        </Text>
        <Button onClick={onDone} style={{ alignSelf: "flex-end" }}>
          Ko'chirib oldim
        </Button>
      </Stack>
    );
  }

  return (
    <SideDrawerForm
      dirty={form.isDirty()}
      onSubmit={form.onSubmit((values) => create.mutate(toInput(values)))}
      actions={
        <>
          <Button color="gray" onClick={onDone}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={create.isPending}>
            Yaratish
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error} />
      <TextInput label="Nomi" placeholder="Masalan, Production" required {...form.getInputProps("name")} />
      <Select label="Amal qilish muddati" data={DAYS_OPTIONS} allowDeselect={false} {...form.getInputProps("days")} />
    </SideDrawerForm>
  );
}
