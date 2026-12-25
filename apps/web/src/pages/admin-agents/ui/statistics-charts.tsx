import { BarChart, DonutChart, LineChart } from "@mantine/charts";
import { Group, SimpleGrid, Stack, Text } from "@mantine/core";

import { RESULT_SERIES, RequestChart } from "@/widgets/request-chart";

import { formatCount, formatSeconds } from "@/entities/integration";

import type { ApiOutputs } from "@/shared/api";
import {
  CHART_BARS,
  CHART_COMMON,
  CHART_HEIGHT,
  CHART_MARGIN,
  CHART_SCALE,
  CHART_STILL,
  ChartCard,
  formatTick,
  timeAxis
} from "@/shared/ui/charts";

import classes from "./statistics-charts.module.scss";

type Statistics = ApiOutputs["agents"]["statistics"];

/** More would not fit; the table under the charts has them all */
const SYSTEMS_SHOWN = 6;

const TOKENS = [
  { name: "inputTokens", label: "Kirish", color: "var(--usage-input)" },
  { name: "outputTokens", label: "Chiqish", color: "var(--usage-output)" }
];
const TIMES = [
  { name: "averageMs", label: "O'rtacha", color: "var(--usage-average)" },
  { name: "slowMs", label: "95% javob shu vaqt ichida", color: "var(--usage-slow)" }
];

function Results({ totals }: Pick<Statistics, "totals">) {
  const ended = totals.done + totals.failed + totals.cancelled;
  return (
    <Group justify="center" gap="lg" mih={CHART_HEIGHT}>
      <DonutChart
        size={150}
        thickness={20}
        paddingAngle={2}
        data={RESULT_SERIES.map(({ name, label, color }) => ({ name: label, value: totals[name], color })).filter(
          ({ value }) => value > 0
        )}
        chartLabel={formatCount(ended)}
        valueFormatter={formatCount}
        tooltipDataSource="segment"
        pieProps={CHART_STILL}
      />
      <Stack gap="xs">
        {RESULT_SERIES.map(({ name, label, color }) => (
          <Group key={name} gap="xs" wrap="nowrap">
            <span className={classes.key} style={{ background: color }} />
            <Text size="sm">
              {label}: {formatCount(totals[name])}
              {ended > 0 && (
                <Text span size="sm" c="dimmed">
                  {" "}
                  ({((totals[name] / ended) * 100).toFixed(1)}%)
                </Text>
              )}
            </Text>
          </Group>
        ))}
      </Stack>
    </Group>
  );
}

/** The same numbers over time, by result and by system. */
export function StatisticsCharts({ timeline, totals, integrations }: Statistics) {
  const overTime = timeAxis(timeline);

  return (
    <Stack gap="sm">
      <RequestChart title="So'rovlar" timeline={timeline} />
      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="sm">
        <ChartCard title="Tokenlar">
          <BarChart
            {...overTime}
            type="stacked"
            series={TOKENS}
            maxBarWidth={24}
            barProps={CHART_BARS}
            valueFormatter={formatCount}
            barChartProps={CHART_MARGIN}
            yAxisProps={{ ...CHART_SCALE, tickFormatter: formatTick }}
          />
        </ChartCard>
        <ChartCard title="Javob vaqti">
          <LineChart
            {...overTime}
            series={TIMES}
            curveType="linear"
            // A time without answers has no answer time: the line breaks there, and dots keep lone values visible
            connectNulls={false}
            dotProps={{ r: timeline.length > 31 ? 1 : 2 }}
            lineProps={CHART_STILL}
            valueFormatter={formatSeconds}
            lineChartProps={CHART_MARGIN}
            yAxisProps={{ ...CHART_SCALE, tickFormatter: (ms: number) => `${formatCount(ms / 1000)} s` }}
          />
        </ChartCard>
        <ChartCard title="Natijalar">
          <Results totals={totals} />
        </ChartCard>
        <ChartCard title="Tizimlar">
          <BarChart
            {...CHART_COMMON}
            type="stacked"
            orientation="vertical"
            data={integrations.slice(0, SYSTEMS_SHOWN)}
            dataKey="name"
            series={[...RESULT_SERIES]}
            maxBarWidth={18}
            barProps={CHART_BARS}
            valueFormatter={formatCount}
            gridAxis="y"
            xAxisProps={{ allowDecimals: false, tickFormatter: formatTick }}
            yAxisProps={{ width: 100 }}
          />
        </ChartCard>
      </SimpleGrid>
    </Stack>
  );
}
