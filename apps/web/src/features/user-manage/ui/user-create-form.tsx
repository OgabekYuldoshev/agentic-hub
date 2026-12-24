import { useRef } from "react";
import { userCreateSchema } from "@adliya/contracts";
import { Button, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";

import { RoleMultiSelect } from "@/entities/role";
import { useCan } from "@/entities/session";

import { getFieldErrors } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { suggestUsername } from "../lib/suggest-username.ts";
import { useCreateUser } from "../model/user-mutations.ts";
import { PasswordGeneratorInput } from "./password-generator-input.tsx";

export function UserCreateForm({ onDone }: { onDone: () => void }) {
  const canAssignRoles = useCan()("ROLE_USER_MANAGE");
  const { mutate, isPending, error } = useCreateUser();
  const form = useForm({
    initialValues: { fullName: "", username: "", email: "", password: "", roleIds: [] as string[] },
    validate: zodValidator(userCreateSchema)
  });

  // The login follows F.I.Sh. until the user types their own; clearing it hands control back
  const usernameEdited = useRef(false);
  const fullNameProps = form.getInputProps("fullName");
  const usernameProps = form.getInputProps("username");

  return (
    <SideDrawerForm
      dirty={form.isDirty()}
      onSubmit={form.onSubmit((values) =>
        mutate(values, { onSuccess: onDone, onError: (failure) => form.setErrors(getFieldErrors(failure)) })
      )}
      actions={
        <>
          <Button color="gray" onClick={onDone}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={isPending}>
            Qo'shish
          </Button>
        </>
      }
    >
      <FormErrorAlert error={error} />
      <TextInput
        label="F.I.Sh."
        placeholder="Aliyev Vali Karimovich"
        required
        data-autofocus
        {...fullNameProps}
        onChange={(event) => {
          fullNameProps.onChange(event);
          if (!usernameEdited.current) form.setFieldValue("username", suggestUsername(event.currentTarget.value));
        }}
      />
      <TextInput
        label="Login"
        placeholder="v.aliyev"
        description="F.I.Sh. dan avtomatik tuziladi, o'zgartirishingiz mumkin"
        autoComplete="off"
        required
        {...usernameProps}
        onChange={(event) => {
          usernameEdited.current = event.currentTarget.value !== "";
          usernameProps.onChange(event);
        }}
      />
      <TextInput
        label="Elektron pochta"
        placeholder="v.aliyev@adliya.uz"
        type="email"
        {...form.getInputProps("email")}
      />
      <PasswordGeneratorInput label="Parol" required {...form.getInputProps("password")} />
      {canAssignRoles && (
        <RoleMultiSelect
          description="«Foydalanuvchi» standart roli avtomatik beriladi"
          {...form.getInputProps("roleIds")}
        />
      )}
    </SideDrawerForm>
  );
}
