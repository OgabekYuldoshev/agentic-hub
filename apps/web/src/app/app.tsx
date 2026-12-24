import { RouterProvider } from "react-router";
import { MantineProvider } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { IconContext } from "@phosphor-icons/react";
import { QueryClientProvider } from "@tanstack/react-query";

import { queryClient } from "@/shared/api";
import { Toaster } from "@/shared/ui/toaster";

import { router } from "./router/index.tsx";
import { cssVariablesResolver, theme } from "./styles/theme.ts";

/** Default size and weight of every icon: change once for the whole app. */
const iconDefaults = { size: 18, weight: "regular" } as const;

export function App() {
  return (
    <MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver} defaultColorScheme="light">
      <Toaster />
      <IconContext.Provider value={iconDefaults}>
        <QueryClientProvider client={queryClient}>
          <ModalsProvider>
            <RouterProvider router={router} />
          </ModalsProvider>
        </QueryClientProvider>
      </IconContext.Provider>
    </MantineProvider>
  );
}
