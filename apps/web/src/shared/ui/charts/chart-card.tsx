import "@mantine/charts/styles.css";

import type { ReactNode } from "react";
import { Group, Paper, Text } from "@mantine/core";

import classes from "./chart-card.module.scss";

interface ChartCardProps {
  title: string;
  /** On the right of the title, e.g. what the colors mean */
  aside?: ReactNode;
  children?: ReactNode;
}

/** One chart with its name. The `--usage-*` colors of charts are known only inside. */
export function ChartCard({ title, aside, children }: ChartCardProps) {
  return (
    <Paper p="sm" miw={0} className={classes.root}>
      <Group justify="space-between" gap="xs">
        <Text size="sm" fw={600}>
          {title}
        </Text>
        {aside}
      </Group>
      {children && <div className={classes.chart}>{children}</div>}
    </Paper>
  );
}
