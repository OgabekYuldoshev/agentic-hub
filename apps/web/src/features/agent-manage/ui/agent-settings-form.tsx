import { type ReactNode, useState } from "react";
import { AGENT_INSTRUCTIONS_MAX, AGENT_OUTPUT_TOKENS, agentConfigureSchema } from "@adliya/contracts";
import { Button, Grid, Group, NumberInput, Paper, Stack, Switch, Text, Textarea } from "@mantine/core";
import { useForm } from "@mantine/form";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";

import type { Agent } from "@/entities/agent";
import { RoleBadges, RoleMultiSelect } from "@/entities/role";
import { useCan } from "@/entities/session";

import { getFieldErrors } from "@/shared/api";
import { useLeaveGuard, zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SectionCard } from "@/shared/ui/section-layout";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { useConfigureAgent } from "../model/agent-mutations.ts";
import classes from "./agent-settings-form.module.scss";
import { InstructionsHistory } from "./instructions-history.tsx";

interface SettingsValues {
  instructions: string;
  internalOnly: boolean;
  /** Mantine's number input holds "" when empty */
  maxOutputTokens: number | string;
  roleIds: string[];
}

const valuesOf = ({ instructions, internalOnly, maxOutputTokens, roles }: Agent): SettingsValues => ({
  instructions,
  internalOnly,
  maxOutputTokens,
  roleIds: roles.map(({ id }) => id)
});

const toInput = ({ maxOutputTokens, ...values }: SettingsValues) => ({
  ...values,
  maxOutputTokens: maxOutputTokens === "" ? Number.NaN : Number(maxOutputTokens)
});

const validate = zodValidator(agentConfigureSchema.omit({ id: true }));

interface AgentSettingsFormProps {
  agent: Agent;
  /** Beside the form, e.g. a chat to try the agent with what is typed now */
  aside?: (draft: ReturnType<typeof toInput>) => ReactNode;
}

/** How an agent answers, and to whom; `AgentForm` has the rest. Without AGENT_MANAGE it is only for reading. */
export function AgentSettingsForm({ agent, aside }: AgentSettingsFormProps) {
  const canManage = useCan()("AGENT_MANAGE");
  const { mutate, isPending, error } = useConfigureAgent();
  const [historyOpened, setHistoryOpened] = useState(false);
  const trial = canManage ? aside : undefined;
  const form = useForm<SettingsValues>({
    initialValues: valuesOf(agent),
    validate: (values) => validate(toInput(values))
  });
  useLeaveGuard(form.isDirty());

  const submit = (values: SettingsValues) =>
    mutate(
      { id: agent.id, ...toInput(values) },
      {
        onError: (failure) => form.setErrors(getFieldErrors(failure)),
        onSuccess: (saved) => {
          // What the server trimmed is shown trimmed, and the form counts as untouched again
          form.setInitialValues(valuesOf(saved));
          form.setValues(valuesOf(saved));
        }
      }
    );

  const fields = (
    <Stack gap="md">
      <FormErrorAlert error={error} />
      <SectionCard
        title="Ko'rsatma"
        description="Agent kimligi, nimaga javob berishi va nimaga bermasligi"
        actions={
          <Button
            size="xs"
            color="gray"
            leftSection={<ClockCounterClockwiseIcon />}
            onClick={() => setHistoryOpened(true)}
          >
            Tarix ({agent.version})
          </Button>
        }
      >
        <Textarea
          aria-label="Ko'rsatma"
          placeholder={
            "Sen FHDYO bo'yicha yordamchisan. Faqat nikoh, tug'ilish va o'lim qaydi haqidagi savollarga javob ber.\nBilmasang, taxmin qilma: bilmasligingni ayt."
          }
          autosize
          minRows={8}
          maxRows={24}
          maxLength={AGENT_INSTRUCTIONS_MAX}
          readOnly={!canManage}
          {...form.getInputProps("instructions")}
        />
      </SectionCard>

      <SectionCard title="Kirish va cheklovlar">
        {canManage ? (
          <RoleMultiSelect
            label="Qaysi rollarga ochiq"
            description="Rol tanlanmasa, agentdan hech kim foydalana olmaydi"
            {...form.getInputProps("roleIds")}
          />
        ) : (
          <Stack gap={4}>
            <Text size="sm" fw={500}>
              Qaysi rollarga ochiq
            </Text>
            <RoleBadges roles={agent.roles} max={10} />
          </Stack>
        )}
        <Switch
          label="Faqat ichki model"
          description="Savollar vazirlik tarmog'idan tashqariga chiqmaydi: tashqi modelni ulab bo'lmaydi"
          disabled={!canManage}
          {...form.getInputProps("internalOnly", { type: "checkbox" })}
        />
        <NumberInput
          label="Javob uzunligi (token)"
          description="Eng ko'pi. Model o'ylashga sarflagan tokenlar ham shunga kiradi"
          min={AGENT_OUTPUT_TOKENS.min}
          max={AGENT_OUTPUT_TOKENS.max}
          step={256}
          allowDecimal={false}
          thousandSeparator=" "
          readOnly={!canManage}
          {...form.getInputProps("maxOutputTokens")}
        />
      </SectionCard>

      {canManage && (
        <Paper withBorder p="sm" className={classes.actions}>
          <Group justify="flex-end" gap="sm">
            {form.isDirty() && (
              <Button color="gray" onClick={() => form.reset()}>
                Bekor qilish
              </Button>
            )}
            <Button type="submit" loading={isPending} disabled={!form.isDirty()}>
              Saqlash
            </Button>
          </Group>
        </Paper>
      )}
    </Stack>
  );

  return (
    <>
      <Grid gap="md" align="flex-start">
        <Grid.Col span={{ base: 12, lg: trial ? 6 : 8 }}>
          <form onSubmit={form.onSubmit(submit)} noValidate>
            {fields}
          </form>
        </Grid.Col>
        {trial && (
          <Grid.Col span={{ base: 12, lg: 6 }} className={classes.aside}>
            {trial(toInput(form.values))}
          </Grid.Col>
        )}
      </Grid>
      <SideDrawer opened={historyOpened} onClose={() => setHistoryOpened(false)} title="Ko'rsatma tarixi">
        <InstructionsHistory
          agentId={agent.id}
          onUse={
            canManage
              ? (instructions) => {
                  form.setFieldValue("instructions", instructions);
                  setHistoryOpened(false);
                }
              : undefined
          }
        />
      </SideDrawer>
    </>
  );
}
