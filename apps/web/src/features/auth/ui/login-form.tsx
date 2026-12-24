import { Button, PasswordInput, Stack, TextInput } from "@mantine/core";
import { isNotEmpty, useForm } from "@mantine/form";
import { LockIcon, SignInIcon, UserIcon } from "@phosphor-icons/react";

import { FormErrorAlert } from "@/shared/ui/form-error-alert";

import { useLogin } from "../model/use-login.ts";

export function LoginForm() {
  const { mutate: login, isPending, error } = useLogin();
  const form = useForm({
    mode: "uncontrolled",
    initialValues: { username: "", password: "" },
    validate: { username: isNotEmpty("Loginni kiriting"), password: isNotEmpty("Parolni kiriting") }
  });

  return (
    <form
      onSubmit={form.onSubmit((values) => login(values, { onError: () => form.setFieldValue("password", "") }))}
      noValidate
    >
      <Stack gap="md">
        <FormErrorAlert error={error} />
        <TextInput
          label="Login"
          placeholder="Loginingizni kiriting"
          autoComplete="username"
          autoCapitalize="none"
          leftSection={<UserIcon />}
          data-autofocus
          key={form.key("username")}
          {...form.getInputProps("username")}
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
