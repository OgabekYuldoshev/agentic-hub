import { userPasswordSchema } from "@agentic-hub/contracts";
import { Alert, Button } from "@mantine/core";
import { useForm } from "@mantine/form";
import { InfoIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";

import { type User, UserCell } from "@/entities/user";

import { getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";
import { QueryContent } from "@/shared/ui/query-content";
import { SideDrawerForm } from "@/shared/ui/side-drawer";

import { useResetUserPassword } from "../model/user-mutations.ts";
import { PasswordGeneratorInput } from "./password-generator-input.tsx";

function PasswordForm({ user, onDone }: { user: User; onDone: () => void }) {
  const { mutate, isPending, error } = useResetUserPassword();
  const form = useForm({
    initialValues: { password: "" },
    validate: zodValidator(userPasswordSchema.pick({ password: true }))
  });

  return (
    <SideDrawerForm
      dirty={form.isDirty()}
      onSubmit={form.onSubmit(({ password }) =>
        mutate(
          { id: user.id, password },
          { onSuccess: onDone, onError: (failure) => form.setErrors(getFieldErrors(failure)) }
        )
      )}
      actions={
        <>
          <Button color="gray" onClick={onDone}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={isPending}>
            Parolni yangilash
          </Button>
        </>
      }
    >
      <UserCell user={user} />
      <Alert variant="filled" icon={<InfoIcon />}>
        Yangi parol saqlangach, foydalanuvchining barcha sessiyalari yopiladi. Parolni unga xavfsiz yo'l bilan
        yetkazing.
      </Alert>
      <FormErrorAlert error={error} />
      <PasswordGeneratorInput label="Yangi parol" required data-autofocus {...form.getInputProps("password")} />
    </SideDrawerForm>
  );
}

export function UserPasswordForm({ userId, onDone }: { userId: string; onDone: () => void }) {
  const query = useQuery(trpc.users.get.queryOptions({ id: userId }));
  return <QueryContent query={query}>{(user) => <PasswordForm user={user} onDone={onDone} />}</QueryContent>;
}
