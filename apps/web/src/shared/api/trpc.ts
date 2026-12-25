import type { AppRouter } from "@agentic-hub/api/router";
import {
  createTRPCClient,
  httpBatchLink,
  httpBatchStreamLink,
  httpLink,
  isNonJsonSerializable,
  splitLink
} from "@trpc/client";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";

import { queryClient } from "./query-client.ts";

const url = "/api/trpc";

export const STREAMED = { streamed: true };

/** For streams: `trpcClient.ai.models.try.mutate(input, { context: STREAMED })`. Everything else goes through `trpc`. */
export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    splitLink({
      // Files go as form data, which cannot share a request with other calls
      condition: (operation) => isNonJsonSerializable(operation.input),
      true: httpLink({ url }),
      false: splitLink({
        condition: (operation) => operation.context.streamed === true,
        true: httpBatchStreamLink({ url }),
        false: httpBatchLink({ url, maxURLLength: 4000 })
      })
    })
  ]
});

/** The whole API, typed from the server's router: `trpc.users.list.queryOptions(...)`. */
export const trpc = createTRPCOptionsProxy<AppRouter>({ client: trpcClient, queryClient });

export type ApiInputs = inferRouterInputs<AppRouter>;
export type ApiOutputs = inferRouterOutputs<AppRouter>;
