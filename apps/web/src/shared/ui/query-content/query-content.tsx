import type { ReactNode } from "react";
import { Center, Loader } from "@mantine/core";

import { FormErrorAlert } from "../form-error-alert/form-error-alert.tsx";

interface QueryContentProps<T> {
  /** Any `useQuery` result */
  query: { data: T | undefined; error: unknown; isPending: boolean };
  children: (data: T) => ReactNode;
}

/**
 * Loading and error states rendered in place (e.g. inside a drawer), so a failed or stale lookup
 * (`?id=` of a deleted record) does not take the whole page down through the route error boundary.
 */
export function QueryContent<T>({ query, children }: QueryContentProps<T>) {
  if (query.isPending) {
    return (
      <Center h={200}>
        <Loader />
      </Center>
    );
  }
  if (query.error || query.data === undefined) return <FormErrorAlert error={query.error} />;
  return children(query.data);
}
