import { passwordChangeSchema } from "@agentic-hub/contracts";
import { Button, Group, PasswordInput, Progress, Stack, Text } from "@mantine/core";
import { useForm } from "@mantine/form";
import { KeyIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { getFieldErrors, trpc } from "@/shared/api";
import { zodValidator } from "@/shared/lib";
import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { passwordStrength } from "../lib/password-strength.ts";

const formSchema = passwordChangeSchema
  .extend({ repeat: z.string() })
  .refine(({ newPassword, repeat }) => newPassword === repeat, {
    path: ["repeat"],
    message: "Parollar mos emas",
    when: () => true
  });

export function PasswordChangeForm() {
  const form = useForm({
    initialValues: { currentPassword: "", newPassword: "", repeat: "" },
    validate: zodValidator(formSchema)
  });
  const strength = passwordStrength(form.values.newPassword);
  const { mutate, isPending, error } = useMutation(
    trpc.profile.changePassword.mutationOptions({
      meta: { silentError: true },
      onSuccess: () => {
        form.reset();
        toast.success("Parol o'zgartirildi, boshqa qurilmalardagi sessiyalar yopildi");
      },
      onError: (failure) => form.setErrors(getFieldErrors(failure))
    })
  );

  return (
    <form
      onSubmit={form.onSubmit(({ currentPassword, newPassword }) => mutate({ currentPassword, newPassword }))}
      noValidate
    >
      <Stack>
        <FormErrorAlert error={error} />
        <PasswordInput
          label="Joriy parol"
          required
          autoComplete="current-password"
          {...form.getInputProps("currentPassword")}
        />
        <PasswordInput
          label="Yangi parol"
          description="Kamida 8 ta belgi"
          required
          autoComplete="new-password"
          {...form.getInputProps("newPassword")}
        />
        {form.values.newPassword && (
          <Group gap="sm" wrap="nowrap">
            <Progress.Root size="sm" flex={1}>
              <Progress.Section value={strength.score} color={strength.color} aria-label="Parol kuchi" />
            </Progress.Root>
            <Text size="xs" fw={600} w={64} ta="right">
              {strength.label}
            </Text>
          </Group>
        )}
        <PasswordInput
          label="Yangi parolni takrorlang"
          required
          autoComplete="new-password"
          {...form.getInputProps("repeat")}
        />
        <Text size="xs" c="dimmed">
          Parol o'zgargach, shu brauzerda qolasiz; boshqa qurilmalardagi sessiyalar yopiladi.
        </Text>
        <Group justify="flex-end">
          <Button type="submit" leftSection={<KeyIcon />} loading={isPending} disabled={!form.isDirty()}>
            Parolni o'zgartirish
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
