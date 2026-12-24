import { profileSchema } from "@adliya/contracts";
import { Button, Group, Stack, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { sessionQuery, useSessionUser } from "@/entities/session";

import { getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

export function ProfileForm() {
  const user = useSessionUser();
  const queryClient = useQueryClient();
  const form = useForm({
    initialValues: { fullName: user.fullName, email: user.email ?? "" },
    validate: zodValidator(profileSchema)
  });
  const { mutate, isPending, error } = useMutation(
    trpc.profile.update.mutationOptions({
      meta: { silentError: true },
      onSuccess: async (saved) => {
        queryClient.setQueryData(sessionQuery().queryKey, saved);
        const values = { fullName: saved.fullName, email: saved.email ?? "" };
        form.setInitialValues(values);
        form.setValues(values);
        form.resetDirty(values);
        toast.success("Profil saqlandi");
        await queryClient.invalidateQueries({ queryKey: trpc.users.pathKey() });
      },
      onError: (failure) => form.setErrors(getFieldErrors(failure))
    })
  );

  return (
    <form onSubmit={form.onSubmit((values) => mutate(values))} noValidate>
      <Stack>
        <FormErrorAlert error={error} />
        <TextInput label="Login" value={user.username} description="Loginni o'zgartirib bo'lmaydi" disabled />
        <TextInput label="F.I.Sh." required {...form.getInputProps("fullName")} />
        <TextInput
          label="Elektron pochta"
          placeholder="v.aliyev@adliya.uz"
          type="email"
          {...form.getInputProps("email")}
        />
        <Group justify="flex-end" gap="sm">
          <Button color="gray" disabled={!form.isDirty()} onClick={form.reset}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={isPending} disabled={!form.isDirty()}>
            Saqlash
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
