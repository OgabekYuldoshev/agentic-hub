import { Link } from "react-router";
import { Group, Text, UnstyledButton } from "@mantine/core";

import { APP_NAME } from "@/shared/config/app.ts";
import { ROUTES } from "@/shared/config/routes.ts";

export function LogoMark({ size = 32 }: { size?: number }) {
  return <img src="/favicon.svg" width={size} height={size} alt="" />;
}

export function Logo({ withText = true }: { withText?: boolean }) {
  return (
    <UnstyledButton component={Link} to={ROUTES.home} aria-label={APP_NAME}>
      <Group gap="xs" wrap="nowrap">
        <LogoMark />
        {withText && (
          <Text fw={700} size="lg">
            {APP_NAME}
          </Text>
        )}
      </Group>
    </UnstyledButton>
  );
}
