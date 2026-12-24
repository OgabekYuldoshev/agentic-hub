import { useRef } from "react";
import {
  TOOL_AUTH_KINDS,
  TOOL_SERVER_KINDS,
  type ToolAuthKind,
  type ToolServerKind,
  toolServerCreateSchema,
  toolServerUpdateSchema
} from "@adliya/contracts";
import { Button, PasswordInput, Select, Switch, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";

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
  description: string;
  baseUrl: string;
  authKind: ToolAuthKind;
  authHeader: string;
  secret: string;
  isExternal: boolean;
  internalOnly: boolean;
  isActive: boolean;
}

/** `undefined` keeps the saved key: the form never sees it. */
const updateOf = (id: string, { kind: _, secret, ...values }: ServerValues) => ({
  id,
  ...values,
  secret: secret.trim() || undefined
});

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
      description: server?.description ?? "",
      baseUrl: server?.baseUrl ?? "",
      authKind: server?.authKind ?? "bearer",
      authHeader: server?.authHeader ?? "X-API-Key",
      secret: "",
      // Until the address says otherwise, the careful answer
      isExternal: server?.isExternal ?? true,
      internalOnly: server?.internalOnly ?? false,
      isActive: server?.isActive ?? true
    },
    validate: (values) =>
      server
        ? zodValidator(toolServerUpdateSchema)(updateOf(server.id, values))
        : zodValidator(toolServerCreateSchema)(values)
  });
  const { kind, authKind, isExternal } = form.values;
  const hasSaved = server?.hasSecret === true;

  /** What a system inside answers stays inside, until somebody decides otherwise. */
  const setExternal = (isExternal: boolean) => form.setValues({ isExternal, internalOnly: !isExternal });

  const submit = (values: ServerValues) => {
    const onError = (failure: unknown) => form.setErrors(getFieldErrors(failure));
    if (server) return update.mutate(updateOf(server.id, values), { onSuccess: onDone, onError });
    return create.mutate(values, {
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
      <Textarea label="Tavsifi" autosize minRows={2} maxRows={5} {...form.getInputProps("description")} />
      <TextInput
        label="Manzil"
        placeholder={kind === "mcp" ? "https://tizim.adliya.uz/mcp" : "https://tizim.adliya.uz/api"}
        required
        {...form.getInputProps("baseUrl")}
        onChange={(event) => {
          const baseUrl = event.currentTarget.value;
          form.setFieldValue("baseUrl", baseUrl);
          if (!locationChosen.current) setExternal(!isLocalAddress(baseUrl));
        }}
      />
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
