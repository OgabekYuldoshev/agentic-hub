import { type ReactNode, useState } from "react";
import {
  AGENT_INSTRUCTIONS_MAX,
  AGENT_OUTPUT_TOKENS,
  AGENT_STATUSES,
  type AgentStatus,
  agentCreateSchema
} from "@adliya/contracts";
import {
  Button,
  Grid,
  Group,
  NumberInput,
  Paper,
  Select,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { ClockCounterClockwiseIcon } from "@phosphor-icons/react";

import { AGENT_STATUS_LABELS, type Agent } from "@/entities/agent";
import { RoleBadges, RoleMultiSelect } from "@/entities/role";
import { useCan } from "@/entities/session";

import { getFieldErrors } from "@/shared/api";
import { useLeaveGuard, zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SectionCard } from "@/shared/ui/section-layout";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { useCreateAgent, useUpdateAgent } from "../model/agent-mutations.ts";
import classes from "./agent-form.module.scss";
import { AgentModelSelect } from "./agent-model-select.tsx";
import { InstructionsHistory } from "./instructions-history.tsx";

const STATUS_OPTIONS = AGENT_STATUSES.map((value) => ({ value, label: AGENT_STATUS_LABELS[value] }));

interface AgentValues {
  name: string;
  description: string;
  status: AgentStatus;
  modelId: string;
  instructions: string;
  internalOnly: boolean;
  /** Mantine's number input holds "" when empty */
  maxOutputTokens: number | string;
  roleIds: string[];
}

const valuesOf = (agent?: Agent): AgentValues => ({
  name: agent?.name ?? "",
  description: agent?.description ?? "",
  status: agent?.status ?? "DRAFT",
  modelId: agent?.model.id ?? "",
  instructions: agent?.instructions ?? "",
  // The careful answer until somebody decides otherwise
  internalOnly: agent?.internalOnly ?? true,
  maxOutputTokens: agent?.maxOutputTokens ?? AGENT_OUTPUT_TOKENS.default,
  roleIds: agent?.roles.map(({ id }) => id) ?? []
});

const toInput = ({ maxOutputTokens, ...values }: AgentValues) => ({
  ...values,
  maxOutputTokens: maxOutputTokens === "" ? Number.NaN : Number(maxOutputTokens)
});

interface AgentFormProps {
  /** Without it a new agent is made */
  agent?: Agent;
  onCreated?: (id: string) => void;
  /** Beside the form, e.g. a chat to try the agent with what is typed now */
  aside?: (draft: ReturnType<typeof toInput>) => ReactNode;
}

/** The whole agent on one page. Without AGENT_MANAGE it is only for reading. */
export function AgentForm({ agent, onCreated, aside }: AgentFormProps) {
  const canManage = useCan()("AGENT_MANAGE");
  const create = useCreateAgent();
  const update = useUpdateAgent();
  const [historyOpened, setHistoryOpened] = useState(false);
  const trial = canManage ? aside : undefined;
  const form = useForm<AgentValues>({
    initialValues: valuesOf(agent),
    validate: (values) => zodValidator(agentCreateSchema)(toInput(values))
  });
  const allowLeaving = useLeaveGuard(form.isDirty());

  const submit = (values: AgentValues) => {
    const onError = (failure: unknown) => form.setErrors(getFieldErrors(failure));
    const input = toInput(values);
    if (!agent) {
      return create.mutate(input, {
        onError,
        onSuccess: ({ id }) => {
          allowLeaving();
          onCreated?.(id);
        }
      });
    }
    return update.mutate(
      { id: agent.id, ...input },
      {
        onError,
        onSuccess: (saved) => {
          // What the server trimmed is shown trimmed, and the form counts as untouched again
          form.setInitialValues(valuesOf(saved));
          form.setValues(valuesOf(saved));
        }
      }
    );
  };

  const fields = (
    <Stack gap="md">
      <FormErrorAlert error={create.error ?? update.error} />
      <SectionCard
        title="Ko'rsatma"
        description="Agent kimligi, nimaga javob berishi va nimaga bermasligi"
        actions={
          agent && (
            <Button
              size="xs"
              color="gray"
              leftSection={<ClockCounterClockwiseIcon />}
              onClick={() => setHistoryOpened(true)}
            >
              Tarix ({agent.version})
            </Button>
          )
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

      <SectionCard title="Asosiy">
        <TextInput
          label="Nomi"
          placeholder="Masalan, FHDYO yordamchisi"
          required
          readOnly={!canManage}
          {...form.getInputProps("name")}
        />
        <Textarea
          label="Tavsif"
          description="Xodimlar agentni tanlashda shuni ko'radi"
          placeholder="Agent nimada yordam berishini yozing"
          autosize
          minRows={2}
          maxRows={4}
          readOnly={!canManage}
          {...form.getInputProps("description")}
        />
        <Select
          label="Holat"
          description="Xodimlarga faqat faol agent ko'rinadi"
          data={STATUS_OPTIONS}
          allowDeselect={false}
          readOnly={!canManage}
          {...form.getInputProps("status")}
        />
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
            <RoleBadges roles={agent?.roles ?? []} max={10} />
          </Stack>
        )}
      </SectionCard>

      <SectionCard title="Model">
        <Switch
          label="Faqat ichki model"
          description="Savollar vazirlik tarmog'idan tashqariga chiqmaydi: tashqi modelni ulab bo'lmaydi"
          disabled={!canManage}
          {...form.getInputProps("internalOnly", { type: "checkbox" })}
        />
        {canManage ? (
          <AgentModelSelect internalOnly={form.values.internalOnly} required {...form.getInputProps("modelId")} />
        ) : (
          <TextInput label="Model" readOnly value={agent?.model.name ?? ""} />
        )}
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
            {agent && form.isDirty() && (
              <Button color="gray" onClick={() => form.reset()}>
                Bekor qilish
              </Button>
            )}
            <Button
              type="submit"
              loading={create.isPending || update.isPending}
              disabled={agent !== undefined && !form.isDirty()}
            >
              {agent ? "Saqlash" : "Yaratish"}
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
      {agent && (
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
      )}
    </>
  );
}
