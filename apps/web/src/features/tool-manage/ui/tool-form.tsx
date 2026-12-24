import {
  placeholdersOf,
  TOOL_ACCESS,
  TOOL_METHODS,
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

import { domainOf, splitUrl } from "../lib/split-url.ts";
import { useCreateTool, useUpdateTool } from "../model/tool-mutations.ts";
import classes from "./tool-form.module.scss";

type Param = ToolRequest["params"][number];
type ParamPlace = Param["place"];

/** Asked only for POST: otherwise the address itself says where a parameter goes. */
const PLACE_OPTIONS: { value: ParamPlace; label: string }[] = [
  { value: "body", label: "JSON" },
  { value: "query", label: "URL (?)" }
];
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
  request: { method: ToolRequest["method"]; url: string; params: ParamValues[] };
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
  /** The domains of the system */
  baseUrls: string[];
  /** Without it a new tool is added */
  tool?: Tool;
  onDone: () => void;
}

/** One request to a REST API as a tool. */
export function ToolForm({ serverId, baseUrls, tool, onDone }: ToolFormProps) {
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
        url: tool?.request?.url ?? "",
        params: tool?.request?.params.map(newParam) ?? []
      }
    },
    validate: (values) => {
      const errors = tool
        ? zodValidator(toolUpdateSchema)({ id: tool.id, ...toInput(values) })
        : zodValidator(toolCreateSchema)({ serverId, ...toInput(values) });
      const domain = domainOf(values.request.url);
      if (domain && !baseUrls.includes(domain))
        errors["request.url"] ??= `${domain} tizim manzillarida yo'q, avval uni tizimga qo'shing`;
      return errors;
    }
  });
  const { params, method, url } = form.values.request;
  const isPost = method === "POST";

  const changeMethod = (next: string | null) => {
    form.setFieldValue("request.method", next === "POST" ? "POST" : "GET");
    if (next === "POST") return;
    const moved = params.map((param) => (param.place === "body" ? { ...param, place: "query" as const } : param));
    form.setFieldValue("request.params", moved);
  };

  /** An address may be pasted whole: what stands in it and after "?" becomes parameters. */
  const takeParams = () => {
    const { url: address, query } = splitUrl(url);
    if (address !== url) form.setFieldValue("request.url", address);
    const names = placeholdersOf(address);
    // Gone from the address, gone from the list
    const kept = params.filter(({ name, place }) => place !== "path" || names.includes(name));
    const found = [
      ...names.map((name) => newParam({ name, place: "path" })),
      ...query.map(({ name, example }) =>
        newParam({ name, place: "query", description: example && `Masalan: ${example}` })
      )
    ];
    for (const param of found) if (param.name && !kept.some(({ name }) => name === param.name)) kept.push(param);
    kept.sort((a, b) => Number(b.place === "path") - Number(a.place === "path"));
    if (kept.length !== params.length || kept.some((param, index) => param !== params[index]))
      form.setFieldValue("request.params", kept);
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
          onChange={changeMethod}
        />
        <TextInput
          label="To'liq manzil"
          placeholder={`${baseUrls[0]}/licenses/{number}?lang=uz`}
          required
          flex={1}
          styles={{ input: { fontFamily: "monospace" } }}
          {...form.getInputProps("request.url")}
          onBlur={takeParams}
        />
      </Group>
      <Text size="xs" c="dimmed">
        O'zgaradigan qismini {"{number}"} kabi yozing, parametrlar o'zi qo'shiladi. Domenlar: {baseUrls.join(", ")}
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
            onClick={() => form.insertListItem("request.params", newParam({ place: isPost ? "body" : "query" }))}
          >
            Parametr
          </Button>
        </Group>
        {params.length === 0 ? (
          <Text size="sm" c="dimmed">
            Parametrsiz so'rov
          </Text>
        ) : (
          <div className={classes.params} data-post={isPost || undefined}>
            <div className={classes.head} aria-hidden>
              <span>Nomi</span>
              <span>Izoh: model nima yozadi</span>
              <span>Turi</span>
              {isPost && <span>Joyi</span>}
              <span>Majburiy</span>
              <span />
            </div>
            {params.map(({ key, name, place }, index) => {
              const at = `request.params.${index}`;
              const inAddress = place === "path";
              return (
                <div key={key} className={classes.param}>
                  <TextInput
                    size="xs"
                    aria-label="Parametr nomi"
                    placeholder="number"
                    readOnly={inAddress}
                    className={classes.name}
                    styles={{ input: { fontFamily: "monospace" } }}
                    {...form.getInputProps(`${at}.name`)}
                  />
                  <TextInput
                    size="xs"
                    aria-label="Parametr izohi"
                    placeholder="Litsenziya raqami, masalan AA-1234"
                    className={classes.description}
                    {...form.getInputProps(`${at}.description`)}
                  />
                  <Select
                    size="xs"
                    aria-label="Parametr turi"
                    data={TYPE_OPTIONS}
                    allowDeselect={false}
                    {...form.getInputProps(`${at}.type`)}
                  />
                  {isPost &&
                    (inAddress ? (
                      <Text size="xs" c="dimmed" className={classes.fixed}>
                        Manzilda
                      </Text>
                    ) : (
                      <Select
                        size="xs"
                        aria-label="Parametr joyi"
                        data={PLACE_OPTIONS}
                        allowDeselect={false}
                        {...form.getInputProps(`${at}.place`)}
                      />
                    ))}
                  <Checkbox
                    size="xs"
                    label="Majburiy"
                    disabled={inAddress}
                    classNames={{ root: classes.required, labelWrapper: classes.requiredLabel }}
                    {...form.getInputProps(`${at}.required`, { type: "checkbox" })}
                  />
                  <Tooltip label={inAddress ? "Manzildan {} ni olib tashlang" : "Olib tashlash"}>
                    <ActionIcon
                      size={30}
                      color="red"
                      variant="light"
                      aria-label={`Olib tashlash: ${name || index + 1}`}
                      data-disabled={inAddress || undefined}
                      aria-disabled={inAddress}
                      onClick={() => !inAddress && form.removeListItem("request.params", index)}
                    >
                      <TrashIcon size={14} />
                    </ActionIcon>
                  </Tooltip>
                </div>
              );
            })}
          </div>
        )}
      </Stack>
    </SideDrawerForm>
  );
}
