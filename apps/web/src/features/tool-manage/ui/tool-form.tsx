import {
  placeholdersOf,
  TOOL_ACCESS,
  TOOL_METHODS,
  TOOL_PARAM_PLACES,
  TOOL_PARAM_TYPES,
  TOOL_PARAMS_MAX,
  type ToolAccess,
  type ToolParamType,
  type ToolRequest,
  toolCreateSchema,
  toolUpdateSchema
} from "@adliya/contracts";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Tooltip
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";

import { TOOL_ACCESS_LABELS, type Tool } from "@/entities/tool";

import { getFieldErrors } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateTool, useUpdateTool } from "../model/tool-mutations.ts";

type Param = ToolRequest["params"][number];
type ParamPlace = Param["place"];

const PLACE_LABELS: Record<ParamPlace, string> = {
  path: "Yo'lda",
  query: "So'rov satrida (?)",
  body: "Tanada (JSON)"
};
const TYPE_LABELS: Record<ToolParamType, string> = {
  string: "Matn",
  integer: "Butun son",
  number: "Son",
  boolean: "Ha / yo'q"
};
const TYPE_OPTIONS = TOOL_PARAM_TYPES.map((value) => ({ value, label: TYPE_LABELS[value] }));
const ACCESS_OPTIONS = TOOL_ACCESS.map((value) => ({ value, label: TOOL_ACCESS_LABELS[value] }));

/** The key only tells the rows apart while they are edited. */
type ParamValues = Param & { key: string };

interface ToolValues {
  name: string;
  title: string;
  description: string;
  access: ToolAccess;
  request: { method: ToolRequest["method"]; path: string; params: ParamValues[] };
}

const newParam = (values: Partial<Param> = {}): ParamValues => ({
  key: crypto.randomUUID(),
  name: "",
  place: "query",
  type: "string",
  description: "",
  required: true,
  ...values
});

const toInput = ({ request, ...values }: ToolValues) => ({
  ...values,
  request: { ...request, params: request.params.map(({ key: _, ...param }) => param) }
});

interface ToolFormProps {
  serverId: string;
  baseUrl: string;
  /** Without it a new tool is added */
  tool?: Tool;
  onDone: () => void;
}

/** One request to a REST API as a tool. */
export function ToolForm({ serverId, baseUrl, tool, onDone }: ToolFormProps) {
  const create = useCreateTool();
  const update = useUpdateTool();
  const form = useForm<ToolValues>({
    initialValues: {
      name: tool?.name ?? "",
      title: tool?.title ?? "",
      description: tool?.description ?? "",
      access: tool?.access ?? "READ",
      request: {
        method: tool?.request?.method ?? "GET",
        path: tool?.request?.path ?? "",
        params: tool?.request?.params.map(newParam) ?? []
      }
    },
    validate: (values) =>
      tool
        ? zodValidator(toolUpdateSchema)({ id: tool.id, ...toInput(values) })
        : zodValidator(toolCreateSchema)({ serverId, ...toInput(values) })
  });
  const { params, method, path } = form.values.request;
  const places = TOOL_PARAM_PLACES.filter((place) => place !== "body" || method === "POST").map((value) => ({
    value,
    label: PLACE_LABELS[value]
  }));

  /** "/licenses/{number}" needs a parameter "number": it is added as soon as the path is written. */
  const addPathParams = () => {
    const missing = placeholdersOf(path).filter((name) => name && !params.some((param) => param.name === name));
    for (const name of new Set(missing)) form.insertListItem("request.params", newParam({ name, place: "path" }));
  };

  const submit = (values: ToolValues) => {
    const callbacks = {
      onSuccess: onDone,
      onError: (failure: unknown) => form.setErrors(getFieldErrors(failure))
    };
    if (tool) return update.mutate({ id: tool.id, ...toInput(values) }, callbacks);
    return create.mutate({ serverId, ...toInput(values) }, callbacks);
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
            disabled={tool !== undefined && !form.isDirty()}
          >
            {tool ? "Saqlash" : "Qo'shish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <TextInput label="Nomi" placeholder="Litsenziyani topish" required {...form.getInputProps("title")} />
        <TextInput
          label="Kod nomi"
          placeholder="find_license"
          required
          styles={{ input: { fontFamily: "monospace" } }}
          {...form.getInputProps("name")}
        />
      </SimpleGrid>
      <Textarea
        label="Tavsifi"
        description="Model toolni shu matnga qarab tanlaydi: nima qilishini va qachon kerakligini yozing"
        placeholder="Litsenziyani raqami bo'yicha topadi: egasi, holati va amal qilish muddatini qaytaradi"
        required
        autosize
        minRows={2}
        maxRows={8}
        {...form.getInputProps("description")}
      />
      <Select
        label="Ma'lumotga ta'siri"
        description={`"O'zgartiradi" deb belgilangan toollarni agentlar hozircha ishlatmaydi`}
        data={ACCESS_OPTIONS}
        allowDeselect={false}
        {...form.getInputProps("access")}
      />
      <Group align="flex-start" gap="sm" wrap="nowrap">
        <Select
          label="So'rov"
          w={110}
          data={[...TOOL_METHODS]}
          allowDeselect={false}
          {...form.getInputProps("request.method")}
        />
        <TextInput
          label="Yo'l"
          placeholder="/licenses/{number}"
          required
          flex={1}
          styles={{ input: { fontFamily: "monospace" } }}
          {...form.getInputProps("request.path")}
          onBlur={addPathParams}
        />
      </Group>
      <Text size="xs" c="dimmed" ff="monospace" style={{ overflowWrap: "anywhere" }}>
        {method} {baseUrl}
        {path}
      </Text>
      <Stack gap="xs">
        <Group justify="space-between">
          <Text size="sm" fw={500}>
            Parametrlar
          </Text>
          <Button
            size="xs"
            variant="light"
            leftSection={<PlusIcon />}
            disabled={params.length >= TOOL_PARAMS_MAX}
            onClick={() => form.insertListItem("request.params", newParam())}
          >
            Parametr
          </Button>
        </Group>
        {params.length === 0 && (
          <Text size="sm" c="dimmed">
            Parametrsiz so'rov
          </Text>
        )}
        {params.map(({ key, name, place }, index) => {
          const at = `request.params.${index}`;
          return (
            <Paper key={key} withBorder p="sm">
              <Stack gap="xs">
                <Group gap="xs" wrap="nowrap" align="flex-start">
                  <TextInput
                    aria-label="Parametr nomi"
                    placeholder="nomi"
                    flex={1}
                    styles={{ input: { fontFamily: "monospace" } }}
                    {...form.getInputProps(`${at}.name`)}
                  />
                  <Select
                    aria-label="Parametr joyi"
                    data={places}
                    allowDeselect={false}
                    flex={1}
                    {...form.getInputProps(`${at}.place`)}
                    onChange={(value) => {
                      form.setFieldValue(`${at}.place`, value);
                      if (value === "path") form.setFieldValue(`${at}.required`, true);
                    }}
                  />
                  <Select
                    aria-label="Parametr turi"
                    data={TYPE_OPTIONS}
                    allowDeselect={false}
                    w={120}
                    {...form.getInputProps(`${at}.type`)}
                  />
                  <Tooltip label="Olib tashlash">
                    <ActionIcon
                      size="input-sm"
                      color="red"
                      variant="light"
                      aria-label={`Olib tashlash: ${name || index + 1}`}
                      onClick={() => form.removeListItem("request.params", index)}
                    >
                      <TrashIcon size={16} />
                    </ActionIcon>
                  </Tooltip>
                </Group>
                <TextInput
                  aria-label="Parametr tavsifi"
                  placeholder="Model uchun: bu yerga nima yoziladi. Masalan, litsenziya raqami, AA-1234"
                  {...form.getInputProps(`${at}.description`)}
                />
                <Checkbox
                  size="xs"
                  label="Majburiy"
                  disabled={place === "path"}
                  {...form.getInputProps(`${at}.required`, { type: "checkbox" })}
                />
              </Stack>
            </Paper>
          );
        })}
      </Stack>
    </SideDrawerForm>
  );
}
