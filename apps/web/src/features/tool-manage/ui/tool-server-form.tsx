import { useRef } from "react";
import {
  TOOL_ADDRESSES_MAX,
  TOOL_AUTH_KINDS,
  TOOL_SERVER_KINDS,
  type ToolAuthKind,
  type ToolServerKind,
  toolServerCreateSchema,
  toolServerUpdateSchema
} from "@agentic-hub/contracts";
import {
  ActionIcon,
  Button,
  Group,
  Input,
  PasswordInput,
  Select,
  Stack,
  Switch,
  TextInput,
  Tooltip
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";

import { TOOL_SERVER_KIND_LABELS, type ToolServer } from "@/entities/tool";

import { getFieldErrors } from "@/shared/api";
import { isLocalAddress, zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useCreateToolServer, useUpdateToolServer } from "../model/tool-mutations.ts";

const KIND_OPTIONS = TOOL_SERVER_KINDS.map((value) => ({ value, label: TOOL_SERVER_KIND_LABELS[value] }));

const AUTH_LABELS: Record<ToolAuthKind, string> = {
  none: "Kalitsiz",
  bearer: "Bearer token",
  header: "Boshqa sarlavhadagi kalit"
};
const AUTH_OPTIONS = TOOL_AUTH_KINDS.map((value) => ({ value, label: AUTH_LABELS[value] }));

interface ServerValues {
  kind: ToolServerKind;
  name: string;
  baseUrls: string[];
  authKind: ToolAuthKind;
  authHeader: string;
  userHeader: string;
  secret: string;
  isExternal: boolean;
  internalOnly: boolean;
  isActive: boolean;
}

/** What was typed for a REST API before the kind was changed is not sent. */
const addressesOf = ({ kind, baseUrls }: ServerValues) => (kind === "mcp" ? baseUrls.slice(0, 1) : baseUrls);

/** `undefined` keeps the saved key: the form never sees it. */
const updateOf = (id: string, values: ServerValues) => {
  const { kind: _, secret, ...rest } = values;
  return { id, ...rest, baseUrls: addressesOf(values), secret: secret.trim() || undefined };
};

const createOf = (values: ServerValues) => ({ ...values, baseUrls: addressesOf(values) });

interface ToolServerFormProps {
  /** Without it a new system is added */
  server?: ToolServer;
  onDone: () => void;
  onCreated?: (server: ToolServer) => void;
}

export function ToolServerForm({ server, onDone, onCreated }: ToolServerFormProps) {
  const create = useCreateToolServer();
  const update = useUpdateToolServer();
  const locationChosen = useRef(server !== undefined);
  const form = useForm<ServerValues>({
    initialValues: {
      kind: server?.kind ?? "mcp",
      name: server?.name ?? "",
      baseUrls: server?.baseUrls ?? [""],
      authKind: server?.authKind ?? "bearer",
      authHeader: server?.authHeader ?? "X-API-Key",
      userHeader: server?.userHeader ?? "",
      secret: "",
      // Until the address says otherwise, the careful answer
      isExternal: server?.isExternal ?? true,
      internalOnly: server?.internalOnly ?? false,
      isActive: server?.isActive ?? true
    },
    validate: (values) =>
      server
        ? zodValidator(toolServerUpdateSchema)(updateOf(server.id, values))
        : zodValidator(toolServerCreateSchema)(createOf(values))
  });
  const { kind, authKind, isExternal } = form.values;
  const hasSaved = server?.hasSecret === true;

  /** What a system inside answers stays inside, until somebody decides otherwise. */
  const setExternal = (isExternal: boolean) => form.setValues({ isExternal, internalOnly: !isExternal });

  const guessLocation = (baseUrls: string[]) => {
    if (!locationChosen.current) setExternal(!baseUrls.every(isLocalAddress));
  };
  const addresses = addressesOf(form.values);

  const submit = (values: ServerValues) => {
    const onError = (failure: unknown) => form.setErrors(getFieldErrors(failure));
    if (server) return update.mutate(updateOf(server.id, values), { onSuccess: onDone, onError });
    return create.mutate(createOf(values), {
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
            disabled={server !== undefined && !form.isDirty()}
          >
            {server ? "Saqlash" : "Qo'shish"}
          </Button>
        </>
      }
    >
      <FormErrorAlert error={create.error ?? update.error} />
      <Select
        label="Turi"
        description={
          kind === "mcp" ? "Toollar ro'yxatini server o'zi beradi" : "Har bir so'rov tool sifatida qo'lda yoziladi"
        }
        data={KIND_OPTIONS}
        allowDeselect={false}
        disabled={server !== undefined}
        {...form.getInputProps("kind")}
      />
      <TextInput label="Nomi" placeholder="Masalan, Litsenziya reyestri" required {...form.getInputProps("name")} />
      <Input.Wrapper
        label={kind === "mcp" ? "Manzil" : "Manzillar"}
        description={
          kind === "mcp"
            ? undefined
            : "Tizimning barcha domenlari. Toollar va kalit faqat shu domenlarga murojaat qiladi"
        }
        required
        labelElement="div"
        error={form.errors.baseUrls}
      >
        <Stack gap="xs" my={4}>
          {addresses.map((_, index) => (
            // The rows have no identity besides their place, and their inputs keep nothing of their own
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            <Group key={index} gap="xs" wrap="nowrap" align="flex-start">
              <TextInput
                aria-label={addresses.length > 1 ? `Manzil ${index + 1}` : "Manzil"}
                placeholder={kind === "mcp" ? "https://tizim.example.uz/mcp" : "https://tizim.example.uz"}
                flex={1}
                {...form.getInputProps(`baseUrls.${index}`)}
                onChange={(event) => {
                  const baseUrl = event.currentTarget.value;
                  form.setFieldValue(`baseUrls.${index}`, baseUrl);
                  guessLocation(addresses.map((address, at) => (at === index ? baseUrl : address)));
                }}
              />
              {addresses.length > 1 && (
                <Tooltip label="Olib tashlash">
                  <ActionIcon
                    size="input-sm"
                    color="red"
                    variant="light"
                    aria-label={`Olib tashlash: manzil ${index + 1}`}
                    onClick={() => {
                      form.removeListItem("baseUrls", index);
                      guessLocation(addresses.filter((_address, at) => at !== index));
                    }}
                  >
                    <TrashIcon size={16} />
                  </ActionIcon>
                </Tooltip>
              )}
            </Group>
          ))}
          {kind === "rest" && addresses.length < TOOL_ADDRESSES_MAX && (
            <Button
              size="xs"
              variant="light"
              leftSection={<PlusIcon />}
              style={{ alignSelf: "flex-start" }}
              onClick={() => form.insertListItem("baseUrls", "")}
            >
              Manzil
            </Button>
          )}
        </Stack>
      </Input.Wrapper>
      <Select label="Kirish usuli" data={AUTH_OPTIONS} allowDeselect={false} {...form.getInputProps("authKind")} />
      {authKind === "header" && <TextInput label="Sarlavha nomi" required {...form.getInputProps("authHeader")} />}
      {authKind !== "none" && (
        <PasswordInput
          label="Kalit"
          placeholder={hasSaved ? "Saqlangan. O'zgartirish uchun yangisini kiriting" : undefined}
          description="Shifrlangan holda saqlanadi va qayta ko'rsatilmaydi"
          required={!hasSaved}
          autoComplete="off"
          {...form.getInputProps("secret")}
        />
      )}
      {authKind !== "none" && (
        <TextInput
          label="Foydalanuvchi sarlavhasi"
          description="Integratsiya savol kimniki ekanini aytsa, ID shu sarlavhada yuboriladi. Faqat tizim shu odamning huquqi bo'yicha javob bersa to'ldiring"
          placeholder="X-User-Id"
          {...form.getInputProps("userHeader")}
        />
      )}
      <Switch
        label="Tashqi tizim"
        description="Vazirlik tarmog'idan tashqarida. Ichki modelda ishlaydigan agentlarga ulanmaydi"
        {...form.getInputProps("isExternal", { type: "checkbox" })}
        onChange={(event) => {
          locationChosen.current = true;
          setExternal(event.currentTarget.checked);
        }}
      />
      <Switch
        label="Faqat ichki"
        description="Javoblari vazirlik tarmog'idan chiqmaydi: faqat ichki modelda ishlaydigan agentlarga ulanadi"
        disabled={isExternal}
        {...form.getInputProps("internalOnly", { type: "checkbox" })}
      />
      <Switch
        label="Faol"
        description="O'chirilsa, agentlar bu tizimga murojaat qilmaydi"
        {...form.getInputProps("isActive", { type: "checkbox" })}
      />
    </SideDrawerForm>
  );
}
