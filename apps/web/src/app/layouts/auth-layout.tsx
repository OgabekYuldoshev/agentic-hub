import { Outlet } from "react-router";
import { Box, Center } from "@mantine/core";

import { APP_BACKGROUND } from "../styles/theme.ts";

export function AuthLayout() {
  return (
    <Center mih="100dvh" p="md" bg={APP_BACKGROUND}>
      <Box w="100%" maw={400}>
        <Outlet />
      </Box>
    </Center>
  );
}
