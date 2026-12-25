import dayjs from "dayjs";

export const CHART_HEIGHT = 200;

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
/** 12.5K on an axis, in full in a tooltip */
export const formatTick = (value: number) => (value < 10_000 ? value.toLocaleString("ru") : compact.format(value));

// Redrawn every few seconds: growing anew each time would only distract
export const CHART_STILL = { isAnimationActive: false };
export const CHART_BARS = { ...CHART_STILL, stroke: "var(--mantine-color-body)", strokeWidth: 1 };
export const CHART_COMMON = {
  h: CHART_HEIGHT,
  strokeDasharray: "0",
  withLegend: true,
  // In the order of the series, not of the alphabet
  legendProps: { verticalAlign: "bottom", itemSorter: null }
} as const;
/** Every number of the scale is shown, and the top one has room above the plot */
export const CHART_SCALE = { interval: 0, allowDecimals: false } as const;
export const CHART_MARGIN = { margin: { top: 8 } };

/** The horizontal axis of a period: hours of one day or days. Tooltips have the date in full. */
export function timeAxis<T extends { from: string }>(timeline: T[]) {
  const hourly = timeline.length === 24;
  return {
    ...CHART_COMMON,
    data: timeline.map(({ from, ...slot }) => ({
      ...slot,
      time: dayjs(from).format(hourly ? "DD.MM.YYYY HH:mm" : "DD.MM.YYYY")
    })),
    dataKey: "time",
    xAxisProps: { tickFormatter: (time: string) => (hourly ? time.slice(-5) : time.slice(0, 5)), minTickGap: 16 }
  };
}
