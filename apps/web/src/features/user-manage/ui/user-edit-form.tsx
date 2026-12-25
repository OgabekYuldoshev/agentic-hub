import { profileSchema } from "@agentic-hub/contracts";
import { Button, Group, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useQuery } from "@tanstack/react-query";

import { RoleMultiSelect } from "@/entities/role";
import { useCan } from "@/entities/session";
import { type User, UserCell, UserStatusBadge } from "@/entities/user";

import { getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useEditUser } from "../model/user-mutations.ts";

function EditForm({ user, onDone }: { user: User; onDone: () => void }) {
  const can = useCan();
  const canUpdate = can("USER_UPDATE");
  const { mutate, isPending, error } = useEditUser();
  const form = useForm({
    initialValues: {
      fullName: user.fullName,
      email: user.email,
      roleIds: user.roles.map((role) => role.id)
    },
    validate: zodValidator(profileSchema)
  });

  const submit = ({ fullName, email, roleIds }: typeof form.values) =>
    mutate(
      {
        id: user.id,
        profile: form.isDirty("fullName") || form.isDirty("email") ? { fullName, email } : undefined,
        roleIds: form.isDirty("roleIds") ? roleIds : undefined
      },
      { onSuccess: onDone, onError: (failure) => form.setErrors(getFieldErrors(failure)) }
    );

  return (
    <SideDrawerForm
      dirty={form.isDirty()}
      onSubmit={form.onSubmit(submit)}
      actions={
        <>
          <Button color="gray" onClick={onDone}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={isPending} disabled={!form.isDirty()}>
            Saqlash
          </Button>
        </>
      }
    >
      <Group justify="space-between" wrap="nowrap">
        <UserCell user={user} />
        <UserStatusBadge status={user.status} />
      </Group>
      <FormErrorAlert error={error} />
      <TextInput label="F.I.Sh." required disabled={!canUpdate} {...form.getInputProps("fullName")} />
      <TextInput
        label="Elektron pochta"
        placeholder="v.aliyev@example.uz"
        type="email"
        required
        disabled={!canUpdate}
        {...form.getInputProps("email")}
      />
      {can("ROLE_USER_MANAGE") && <RoleMultiSelect {...form.getInputProps("roleIds")} />}
    </SideDrawerForm>
  );
}

export function UserEditForm({ userId, onDone }: { userId: string; onDone: () => void }) {
  const query = useQuery(trpc.users.get.queryOptions({ id: userId }));
  return <QueryContent query={query}>{(user) => <EditForm user={user} onDone={onDone} />}</QueryContent>;
}
