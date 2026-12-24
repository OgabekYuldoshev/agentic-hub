import type { AppRouter } from "@adliya/api/router";
import { createTRPCClient, httpBatchLink, httpLink, isNonJsonSerializable, splitLink } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";

import { queryClient } from "./query-client.ts";

const url = "/api/trpc";

const client = createTRPCClient<AppRouter>({
  links: [
    splitLink({
      // Files go as form data, which cannot share a request with other calls
      condition: (operation) => isNonJsonSerializable(operation.input),
      true: httpLink({ url }),
      false: httpBatchLink({ url, maxURLLength: 4000 })
    })
  ]
});

/** The whole API, typed from the server's router: `trpc.users.list.queryOptions(...)`. */
export const trpc = createTRPCOptionsProxy<AppRouter>({ client, queryClient });

export type ApiOutputs = inferRouterOutputs<AppRouter>;
