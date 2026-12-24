import {
  Alert,
  Badge,
  Button,
  Code,
  Group,
  JsonInput,
  NumberInput,
  ScrollArea,
  Select,
  Stack,
  Text,
  TextInput
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { PlayIcon } from "@phosphor-icons/react";

import type { Tool } from "@/entities/tool";

import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { argumentsOf, fieldsOf, type InputField, isJson } from "../lib/input-fields.ts";
import { useRunTool } from "../model/tool-mutations.ts";

const YES_NO = [
  { value: "true", label: "Ha" },
  { value: "false", label: "Yo'q" }
];

/** JSON answers are easier to read with line breaks. */
const pretty = (text: string) => (isJson(text) ? JSON.stringify(JSON.parse(text), null, 2) : text);

/** Calls a tool by hand, as a model would. */
export function ToolRunForm({ tool }: { tool: Tool }) {
  const { mutate, data: result, isPending, error } = useRunTool();
  const fields = fieldsOf(tool.inputSchema);
  // Keyed by the place of the field: Mantine would take the dots of a name for a path
  const form = useForm<{ typed: string[] }>({
    initialValues: { typed: fields.map(() => "") },
    validate: ({ typed }) =>
      Object.fromEntries(
        fields.flatMap(({ kind, required }, index) => {
          const text = typed[index]?.trim() ?? "";
          if (text === "") return required ? [[`typed.${index}`, "Qiymat kiriting"]] : [];
          return kind === "json" && !isJson(text) ? [[`typed.${index}`, "JSON noto'g'ri"]] : [];
        })
      )
  });

  const submit = ({ typed }: { typed: string[] }) => {
    const byName = Object.fromEntries(fields.map(({ name }, index) => [name, typed[index] ?? ""]));
    mutate({ id: tool.id, input: argumentsOf(fields, byName) });
  };

  const inputOf = ({ label, description, kind, choices, required }: InputField, index: number) => {
    const { value, onChange, error: problem } = form.getInputProps(`typed.${index}`);
    const common = { label, description, required, value, error: problem };
    switch (kind) {
      case "number":
        return <NumberInput {...common} onChange={(next) => onChange(String(next))} />;
      case "boolean":
        return <Select {...common} data={YES_NO} clearable onChange={(next) => onChange(next ?? "")} />;
      case "choice":
        return <Select {...common} data={choices} clearable onChange={(next) => onChange(next ?? "")} />;
      case "json":
        return <JsonInput {...common} placeholder="JSON" autosize minRows={2} maxRows={10} onChange={onChange} />;
      default:
        return <TextInput {...common} onChange={onChange} />;
    }
  };

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed" style={{ whiteSpace: "pre-wrap" }}>
        {tool.description}
      </Text>
      {tool.access === "WRITE" ? (
        <Alert color="orange" variant="light">
          Bu tool ma'lumotni o'zgartiradi, hozircha ishlatib bo'lmaydi.
        </Alert>
      ) : (
        <form onSubmit={form.onSubmit(submit)} noValidate>
          <Stack gap="sm">
            {fields.map((field, index) => (
              <div key={field.name}>{inputOf(field, index)}</div>
            ))}
            {fields.length === 0 && <Text size="sm">Parametr kerak emas.</Text>}
            <Group justify="flex-end">
              <Button type="submit" leftSection={<PlayIcon />} loading={isPending}>
                Chaqirish
              </Button>
            </Group>
          </Stack>
        </form>
      )}
      <FormErrorAlert error={error} />
      {result && !isPending && (
        <Stack gap={6}>
          <Group gap="xs">
            <Badge variant="light" color={result.ok ? "teal" : "red"}>
              {result.ok ? "Javob keldi" : "Xatolik"}
            </Badge>
            <Text size="xs" c="dimmed">
              {result.ms} ms
            </Text>
          </Group>
          <ScrollArea.Autosize mah={420}>
            <Code block style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {pretty(result.output)}
            </Code>
          </ScrollArea.Autosize>
        </Stack>
      )}
    </Stack>
  );
}
