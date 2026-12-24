import { Button, PasswordInput, Stack, TextInput } from "@mantine/core";
import { isEmail, isNotEmpty, useForm } from "@mantine/form";
import { EnvelopeSimpleIcon, LockIcon, SignInIcon } from "@phosphor-icons/react";

import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { useLogin } from "../model/use-login.ts";

export function LoginForm() {
  const { mutate: login, isPending, error } = useLogin();
  const form = useForm({
    mode: "uncontrolled",
    initialValues: { email: "", password: "" },
    validate: { email: isEmail("Elektron pochta noto'g'ri"), password: isNotEmpty("Parolni kiriting") }
  });

  return (
    <form
      onSubmit={form.onSubmit((values) => login(values, { onError: () => form.setFieldValue("password", "") }))}
      noValidate
    >
      <Stack gap="md">
        <FormErrorAlert error={error} />
        <TextInput
          label="Elektron pochta"
          placeholder="Elektron pochtangizni kiriting"
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          leftSection={<EnvelopeSimpleIcon />}
          data-autofocus
          key={form.key("email")}
          {...form.getInputProps("email")}
        />
        <PasswordInput
          label="Parol"
          placeholder="Parolingizni kiriting"
          autoComplete="current-password"
          leftSection={<LockIcon />}
          key={form.key("password")}
          {...form.getInputProps("password")}
        />
        <Button type="submit" size="md" fullWidth leftSection={<SignInIcon />} loading={isPending}>
          Kirish
        </Button>
      </Stack>
    </form>
  );
}
