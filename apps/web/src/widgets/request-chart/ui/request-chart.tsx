import { BarChart } from "@mantine/charts";
import { Group, Text } from "@mantine/core";

import { formatCount } from "@/entities/integration";

import type { ApiOutputs } from "@/shared/api";
import { CHART_BARS, CHART_MARGIN, CHART_SCALE, ChartCard, formatTick, timeAxis } from "@/shared/ui/charts";

import classes from "./request-chart.module.scss";

const HEIGHT = 130;

/** How requests end, in the same colors everywhere. */
export const RESULT_SERIES = [
  { name: "done", label: "Javob berildi", color: "var(--usage-done)" },
  { name: "failed", label: "Xatolik", color: "var(--usage-failed)" },
  { name: "cancelled", label: "Uzilgan", color: "var(--usage-cancelled)" }
] as const;

interface RequestChartProps {
  title: string;
  timeline: ApiOutputs["agents"]["statistics"]["timeline"];
}

/** How many questions came through the API and how they ended. */
export function RequestChart({ title, timeline }: RequestChartProps) {
  const totals = RESULT_SERIES.map((series) => ({
    ...series,
    total: timeline.reduce((sum, slot) => sum + slot[series.name], 0)
  }));
  if (totals.every(({ total }) => total === 0))
    return (
      <ChartCard
        title={title}
        aside={
          <Text size="sm" c="dimmed">
            So'rov bo'lmagan
          </Text>
        }
      />
    );

  const legend = (
    <Group gap="md">
      {totals.map(({ name, label, color, total }) => (
        <Group key={name} gap={6} wrap="nowrap">
          <span className={classes.key} style={{ background: color }} />
          <Text size="xs" c="dimmed">
            {label}: {formatCount(total)}
          </Text>
        </Group>
      ))}
    </Group>
  );
  return (
    <ChartCard title={title} aside={legend}>
      <BarChart
        {...timeAxis(timeline)}
        h={HEIGHT}
        withLegend={false}
        type="stacked"
        series={[...RESULT_SERIES]}
        maxBarWidth={24}
        barProps={CHART_BARS}
        valueFormatter={formatCount}
        barChartProps={CHART_MARGIN}
        yAxisProps={{ ...CHART_SCALE, tickFormatter: formatTick }}
      />
    </ChartCard>
  );
}
