import { useRef } from "react";
import { type Permission, roleCreateSchema, SUPER_ADMIN_ROLE } from "@agentic-hub/contracts";
import { Alert, Button, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { ShieldWarningIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import type { Role } from "@/entities/role";
import { useCan } from "@/entities/session";

import { getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { codeFromName } from "../lib/code-from-name.ts";
import { useCreateRole, useEditRole } from "../model/role-mutations.ts";
import { PermissionPicker } from "./permission-picker.tsx";

interface RoleValues {
  code: string;
  name: string;
  description: string;
  permissions: Permission[];
}

const validate = zodValidator(roleCreateSchema);

function protectionNote(role: Role | null): string | null {
  if (role?.code === SUPER_ADMIN_ROLE) {
    return "SUPER_ADMIN himoyalangan: uning ruxsatlarini o'zgartirib yoki o'zini o'chirib bo'lmaydi.";
  }
  return role?.isSystem ? "Tizim roli himoyalangan: uning nomini o'zgartirib yoki o'zini o'chirib bo'lmaydi." : null;
}

function Form({ current: role, template, onDone }: { current: Role | null; template?: Role; onDone: () => void }) {
  const can = useCan();
  const canAssign = can("ROLE_ASSIGN_PERMISSIONS") && role?.code !== SUPER_ADMIN_ROLE;
  const canDetails = role ? can("ROLE_UPDATE") && !role.isSystem : can("ROLE_CREATE");
  const canSave = canDetails || canAssign;
  const create = useCreateRole();
  const edit = useEditRole();
  const codeEdited = useRef(false);

  const cloneName = template ? `${template.name} (nusxa)`.slice(0, 200) : "";
  // A clone starts with what the current user may give
  const cloned = canAssign ? (template?.permissions ?? []).filter((code) => can(code)) : [];
  const form = useForm<RoleValues>({
    initialValues: {
      code: role?.code ?? codeFromName(cloneName),
      name: role?.name ?? cloneName,
      description: role?.description ?? template?.description ?? "",
      permissions: role?.permissions ?? cloned
    },
    validate
  });
  const note = protectionNote(role);

  const submit = ({ code, name, description, permissions }: RoleValues) => {
    const callbacks = {
      onSuccess: onDone,
      onError: (failure: unknown) => form.setErrors(getFieldErrors(failure))
    };
    if (!role) return create.mutate({ code, name, description, permissions }, callbacks);
    const permissionsChanged = new Set(permissions).symmetricDifference(new Set(role.permissions)).size > 0;
    const detailsChanged = form.isDirty("name") || form.isDirty("description");
    return edit.mutate(
      {
        id: role.id,
        details: detailsChanged ? { name, description } : undefined,
        permissions: permissionsChanged ? permissions : undefined
      },
      callbacks
    );
  };

  return (
    <SideDrawerForm
      dirty={form.isDirty()}
      onSubmit={form.onSubmit(submit)}
      actions={
        <>
          <Button color="gray" onClick={onDone}>
            {canSave ? "Bekor qilish" : "Yopish"}
          </Button>
          {canSave && (
            <Button
              type="submit"
              loading={create.isPending || edit.isPending}
              disabled={role !== null && !form.isDirty()}
            >
              {role ? "Saqlash" : "Qo'shish"}
            </Button>
          )}
        </>
      }
    >
      {note && (
        <Alert color="orange" variant="filled" icon={<ShieldWarningIcon />}>
          {note}
        </Alert>
      )}
      <FormErrorAlert error={create.error ?? edit.error} />
      <TextInput
        label="Nomi"
        placeholder="Rol nomini kiriting"
        required
        disabled={!canDetails}
        {...form.getInputProps("name")}
        onChange={(event) => {
          const name = event.currentTarget.value;
          form.setFieldValue("name", name);
          if (!role && !codeEdited.current) form.setFieldValue("code", codeFromName(name));
        }}
      />
      <TextInput
        label="Kod"
        placeholder="Rol kodini kiriting"
        description={role ? "Kodni o'zgartirib bo'lmaydi" : "Nomidan qisqa kod avtomatik yaratiladi"}
        required={!role}
        disabled={role !== null}
        {...form.getInputProps("code")}
        onChange={(event) => {
          codeEdited.current = event.currentTarget.value !== "";
          form.setFieldValue("code", event.currentTarget.value.toUpperCase());
        }}
      />
      <Textarea
        label="Tavsif"
        placeholder="Rol tavsifini kiriting"
        autosize
        minRows={2}
        maxRows={4}
        disabled={!canDetails}
        {...form.getInputProps("description")}
      />
      <PermissionPicker
        value={form.values.permissions}
        onChange={(codes) => form.setFieldValue("permissions", codes)}
        disabled={!canAssign}
      />
    </SideDrawerForm>
  );
}

interface RoleFormProps {
  /** Edits (or, without the permissions for it, shows) this role */
  roleId?: string;
  /** Creates a role prefilled from this one */
  cloneOf?: string;
  onDone: () => void;
}

/** Without `roleId` and `cloneOf` creates an empty role. */
export function RoleForm({ roleId, cloneOf, onDone }: RoleFormProps) {
  const id = roleId ?? cloneOf;
  if (!id) return <Form current={null} onDone={onDone} />;
  return <LoadedForm id={id} clone={!roleId} onDone={onDone} />;
}

function LoadedForm({ id, clone, onDone }: { id: string; clone: boolean; onDone: () => void }) {
  const query = useQuery(trpc.roles.get.queryOptions({ id }));
  return (
    <QueryContent query={query}>
      {(role) => <Form current={clone ? null : role} template={clone ? role : undefined} onDone={onDone} />}
    </QueryContent>
  );
}
