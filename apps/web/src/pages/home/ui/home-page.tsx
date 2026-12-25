import { lazy, Suspense } from "react";
import { Skeleton, Stack } from "@mantine/core";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { useSessionUser } from "@/entities/session";

import { trpc } from "@/shared/api";
import { useDocumentTitle } from "@/shared/lib";
import { PageHeader } from "@/shared/ui/page-header";
import { QueryContent } from "@/shared/ui/query-content";

import { AgentsHealth } from "./agents-health.tsx";
import { OverviewFigures } from "./overview-figures.tsx";
import { ProblemList } from "./problem-list.tsx";

const RequestChart = lazy(async () => ({ default: (await import("@/widgets/request-chart")).RequestChart }));

const REFRESH_MS = 30_000;

/** The state of the platform at a glance: what is wrong first, then how much it is used. */
export function HomePage() {
  useDocumentTitle("Bosh sahifa");
  const user = useSessionUser();
  const query = useQuery(
    trpc.overview.get.queryOptions(undefined, { placeholderData: keepPreviousData, refetchInterval: REFRESH_MS })
  );

  return (
    <Stack gap="md">
      <PageHeader title={`Xush kelibsiz, ${user.fullName}`} />
      <QueryContent query={query}>
        {(overview) => (
          <>
            <ProblemList problems={overview.problems} />
            <OverviewFigures overview={overview} />
            {overview.agents && <AgentsHealth agents={overview.agents} />}
            {overview.usage && (
              <Suspense fallback={<Skeleton h={260} radius="md" />}>
                <RequestChart title="So'rovlar, 7 kun" timeline={overview.usage.week} />
              </Suspense>
            )}
          </>
        )}
      </QueryContent>
    </Stack>
  );
}
