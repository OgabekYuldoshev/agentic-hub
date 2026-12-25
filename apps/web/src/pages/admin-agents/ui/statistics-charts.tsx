import "@mantine/charts/styles.css";

import type { ReactNode } from "react";
import { BarChart, DonutChart, LineChart } from "@mantine/charts";
import { Group, Paper, SimpleGrid, Stack, Text } from "@mantine/core";
import dayjs from "dayjs";

import { formatCount, formatSeconds } from "@/entities/integration";

import type { ApiOutputs } from "@/shared/api";

import classes from "./statistics-charts.module.scss";

type Statistics = ApiOutputs["agents"]["statistics"];

const HEIGHT = 200;
/** More would not fit; the table under the charts has them all */
const SYSTEMS_SHOWN = 6;

const RESULTS = [
  { name: "done", label: "Javob berildi", color: "var(--usage-done)" },
  { name: "failed", label: "Xatolik", color: "var(--usage-failed)" },
  { name: "cancelled", label: "Uzilgan", color: "var(--usage-cancelled)" }
] as const;
const TOKENS = [
  { name: "inputTokens", label: "Kirish", color: "var(--usage-input)" },
  { name: "outputTokens", label: "Chiqish", color: "var(--usage-output)" }
];
const TIMES = [
  { name: "averageMs", label: "O'rtacha", color: "var(--usage-average)" },
  { name: "slowMs", label: "95% javob shu vaqt ichida", color: "var(--usage-slow)" }
];

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
/** 12.5K on an axis, in full in a tooltip */
const formatTick = (value: number) => (value < 10_000 ? formatCount(value) : compact.format(value));

// Redrawn every few seconds: growing anew each time would only distract
const STILL = { isAnimationActive: false };
const BARS = { ...STILL, stroke: "var(--mantine-color-body)", strokeWidth: 1 };
const COMMON = {
  h: HEIGHT,
  strokeDasharray: "0",
  withLegend: true,
  // In the order of the series, not of the alphabet
  legendProps: { verticalAlign: "bottom", itemSorter: null }
} as const;
/** Every number of the scale is shown, and the top one has room above the plot */
const SCALE = { interval: 0, allowDecimals: false } as const;
const MARGIN = { margin: { top: 8 } };

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper p="sm" miw={0}>
      <Text size="sm" fw={600} mb="sm">
        {title}
      </Text>
      {children}
    </Paper>
  );
}

function Results({ totals }: Pick<Statistics, "totals">) {
  const ended = totals.done + totals.failed + totals.cancelled;
  return (
    <Group justify="center" gap="lg" mih={HEIGHT}>
      <DonutChart
        size={150}
        thickness={20}
        paddingAngle={2}
        data={RESULTS.map(({ name, label, color }) => ({ name: label, value: totals[name], color })).filter(
          ({ value }) => value > 0
        )}
        chartLabel={formatCount(ended)}
        valueFormatter={formatCount}
        tooltipDataSource="segment"
        pieProps={STILL}
      />
      <Stack gap="xs">
        {RESULTS.map(({ name, label, color }) => (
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
  const hourly = timeline.length === 24;
  const slots = timeline.map(({ from, ...slot }) => ({
    ...slot,
    time: dayjs(from).format(hourly ? "DD.MM.YYYY HH:mm" : "DD.MM.YYYY")
  }));
  const overTime = {
    ...COMMON,
    data: slots,
    dataKey: "time",
    xAxisProps: { tickFormatter: (time: string) => (hourly ? time.slice(-5) : time.slice(0, 5)), minTickGap: 16 }
  };

  return (
    <Stack gap="sm" className={classes.root}>
      <ChartCard title="So'rovlar">
        <BarChart
          {...overTime}
          type="stacked"
          series={[...RESULTS]}
          maxBarWidth={24}
          barProps={BARS}
          valueFormatter={formatCount}
          barChartProps={MARGIN}
          yAxisProps={{ ...SCALE, tickFormatter: formatTick }}
        />
      </ChartCard>
      <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="sm">
        <ChartCard title="Tokenlar">
          <BarChart
            {...overTime}
            type="stacked"
            series={TOKENS}
            maxBarWidth={24}
            barProps={BARS}
            valueFormatter={formatCount}
            barChartProps={MARGIN}
            yAxisProps={{ ...SCALE, tickFormatter: formatTick }}
          />
        </ChartCard>
        <ChartCard title="Javob vaqti">
          <LineChart
            {...overTime}
            series={TIMES}
            curveType="linear"
            // A time without answers has no answer time: the line breaks there, and dots keep lone values visible
            connectNulls={false}
            dotProps={{ r: slots.length > 31 ? 1 : 2 }}
            lineProps={STILL}
            valueFormatter={formatSeconds}
            lineChartProps={MARGIN}
            yAxisProps={{ ...SCALE, tickFormatter: (ms: number) => `${formatCount(ms / 1000)} s` }}
          />
        </ChartCard>
        <ChartCard title="Natijalar">
          <Results totals={totals} />
        </ChartCard>
        <ChartCard title="Tizimlar">
          <BarChart
            {...COMMON}
            type="stacked"
            orientation="vertical"
            data={integrations.slice(0, SYSTEMS_SHOWN)}
            dataKey="name"
            series={[...RESULTS]}
            maxBarWidth={18}
            barProps={BARS}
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
