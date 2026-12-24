import { type ReactNode, useState } from "react";
import { AGENT_INSTRUCTIONS_MAX, AGENT_OUTPUT_TOKENS, agentConfigureSchema } from "@adliya/contracts";
import { Button, Group, NumberInput, Switch, Textarea } from "@mantine/core";
import { useForm } from "@mantine/form";
import {
  BooksIcon,
  ChatCircleTextIcon,
  ClockCounterClockwiseIcon,
  NotePencilIcon,
  SlidersHorizontalIcon,
  WrenchIcon
} from "@phosphor-icons/react";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import type { Agent } from "@/entities/agent";
import { useCan } from "@/entities/session";

import { getFieldErrors } from "@/shared/api";
import { useLeaveGuard, zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SectionCard, SectionLayout, type SectionNavItem } from "@/shared/ui/section-layout";
import { SideDrawer } from "@/shared/ui/side-drawer";

import { INSTRUCTIONS_EXAMPLE } from "../config/instructions-example.ts";
import { useConfigureAgent } from "../model/agent-mutations.ts";
import { AgentKnowledgeSection } from "./agent-knowledge-section.tsx";
import classes from "./agent-settings-form.module.scss";
import { AgentToolsSection } from "./agent-tools-section.tsx";
import { InstructionsHistory } from "./instructions-history.tsx";

const TABS = ["instructions", "knowledge", "tools", "limits", "trial"] as const;
type Tab = (typeof TABS)[number];

const MENU: SectionNavItem<Tab>[] = [
  { value: "instructions", label: "Ko'rsatma", icon: <NotePencilIcon size={18} />, to: "?tab=instructions" },
  { value: "knowledge", label: "Bilim bazasi", icon: <BooksIcon size={18} />, to: "?tab=knowledge" },
  { value: "tools", label: "Toollar", icon: <WrenchIcon size={18} />, to: "?tab=tools" },
  { value: "limits", label: "Cheklovlar", icon: <SlidersHorizontalIcon size={18} />, to: "?tab=limits" },
  { value: "trial", label: "Sinash", icon: <ChatCircleTextIcon size={18} />, to: "?tab=trial" }
];

interface SettingsValues {
  instructions: string;
  knowledgeBaseIds: string[];
  toolIds: string[];
  internalOnly: boolean;
  /** Mantine's number input holds "" when empty */
  maxOutputTokens: number | string;
}

const valuesOf = ({ instructions, knowledgeBases, tools, internalOnly, maxOutputTokens }: Agent): SettingsValues => ({
  instructions,
  knowledgeBaseIds: knowledgeBases.map(({ id }) => id),
  toolIds: tools.map(({ id }) => id),
  internalOnly,
  maxOutputTokens
});

const toInput = ({ maxOutputTokens, ...values }: SettingsValues) => ({
  ...values,
  maxOutputTokens: maxOutputTokens === "" ? Number.NaN : Number(maxOutputTokens)
});

const validate = zodValidator(agentConfigureSchema.omit({ id: true }));

interface AgentSettingsFormProps {
  agent: Agent;
  /** The "Sinash" section: a chat to try the agent with what is typed now */
  trial: (draft: ReturnType<typeof toInput>) => ReactNode;
}

/** How an agent answers; `AgentForm` has the rest. Without AGENT_MANAGE it is only for reading. */
export function AgentSettingsForm({ agent, trial }: AgentSettingsFormProps) {
  const canManage = useCan()("AGENT_MANAGE");
  const { mutate, isPending, error } = useConfigureAgent();
  const [tab, setTab] = useQueryState("tab", parseAsStringLiteral(TABS).withDefault("instructions"));
  const [historyOpened, setHistoryOpened] = useState(false);
  const form = useForm<SettingsValues>({
    initialValues: valuesOf(agent),
    validate: (values) => validate(toInput(values))
  });
  useLeaveGuard(form.isDirty());

  /** A message in a closed section would not be seen */
  const showErrors = (errors: Record<string, ReactNode>) => {
    if (errors.instructions) void setTab("instructions");
    else if (errors.knowledgeBaseIds) void setTab("knowledge");
    else if (errors.toolIds) void setTab("tools");
    else if (Object.keys(errors).length > 0) void setTab("limits");
  };

  const submit = (values: SettingsValues) =>
    mutate(
      { id: agent.id, ...toInput(values) },
      {
        onError: (failure) => {
          const errors = getFieldErrors(failure);
          form.setErrors(errors);
          showErrors(errors);
        },
        onSuccess: (saved) => {
          form.setInitialValues(valuesOf(saved));
          // What the server trimmed is shown trimmed, but what was typed while it was saving stays
          const typed = form.getValues();
          if (JSON.stringify(typed) === JSON.stringify(values)) form.setValues(valuesOf(saved));
        }
      }
    );

  const dirty = form.isDirty();

  // The sections are parts of one form: saving in any of them saves them all
  const actions = canManage && (
    <Group justify="flex-end" gap="sm">
      {dirty && (
        <Button color="gray" onClick={() => form.reset()}>
          Bekor qilish
        </Button>
      )}
      <Button type="submit" loading={isPending} disabled={!dirty}>
        Saqlash
      </Button>
    </Group>
  );

  return (
    <SectionLayout
      items={canManage ? MENU : MENU.filter(({ value }) => value !== "trial")}
      active={tab}
      label="Agent bo'limlari"
    >
      {tab !== "trial" && (
        <form
          onSubmit={form.onSubmit(submit, showErrors)}
          noValidate
          className={tab === "instructions" ? classes.screen : undefined}
        >
          {tab === "instructions" && (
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
              fill
            >
              <FormErrorAlert error={error} />
              <Textarea
                aria-label="Ko'rsatma"
                placeholder={INSTRUCTIONS_EXAMPLE}
                maxLength={AGENT_INSTRUCTIONS_MAX}
                readOnly={!canManage}
                classNames={{ root: classes.fill, wrapper: classes.fill, input: classes.text }}
                {...form.getInputProps("instructions")}
              />
              {actions}
            </SectionCard>
          )}
          {tab === "knowledge" && (
            <AgentKnowledgeSection
              attached={agent.knowledgeBases}
              readOnly={!canManage}
              value={form.values.knowledgeBaseIds}
              onChange={(ids) => form.setFieldValue("knowledgeBaseIds", ids)}
              error={form.errors.knowledgeBaseIds}
            >
              {/* The select shows an error of its own */}
              {!form.errors.knowledgeBaseIds && <FormErrorAlert error={error} />}
              {actions}
            </AgentKnowledgeSection>
          )}
          {tab === "tools" && (
            <AgentToolsSection
              attached={agent.tools}
              internalOnly={form.values.internalOnly}
              readOnly={!canManage}
              value={form.values.toolIds}
              onChange={(ids) => form.setFieldValue("toolIds", ids)}
              error={form.errors.toolIds}
            >
              {!form.errors.toolIds && <FormErrorAlert error={error} />}
              {actions}
            </AgentToolsSection>
          )}
          {tab === "limits" && (
            <SectionCard title="Cheklovlar" description="Agent qaysi modellarda ishlashi va qancha yozishi mumkin">
              <FormErrorAlert error={error} />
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
              {actions}
            </SectionCard>
          )}
        </form>
      )}
      {canManage && (
        // Only hidden behind another section: the conversation goes on after a change of the instructions
        <div className={classes.screen} style={tab === "trial" ? undefined : { display: "none" }}>
          {trial(toInput(form.values))}
        </div>
      )}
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
    </SectionLayout>
  );
}
