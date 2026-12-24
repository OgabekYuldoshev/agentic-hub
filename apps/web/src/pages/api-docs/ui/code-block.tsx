import { useState } from "react";
import { ActionIcon, CopyButton, Group, Paper, SegmentedControl, Text, Tooltip } from "@mantine/core";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";

import type { Sample } from "../config/samples.ts";
import classes from "./code-block.module.scss";

/** One example, in the languages it is given in. */
export function CodeBlock({ samples, label }: { samples: Sample[]; label: string }) {
  const [language, setLanguage] = useState(samples[0]?.language ?? "");
  const code = samples.find((sample) => sample.language === language)?.code ?? "";

  return (
    <Paper withBorder radius="md" className={classes.root}>
      <Group justify="space-between" px="sm" py={6} gap="xs" wrap="nowrap" className={classes.head}>
        {samples.length > 1 ? (
          <SegmentedControl
            size="xs"
            aria-label={label}
            data={samples.map((sample) => sample.language)}
            value={language}
            onChange={setLanguage}
          />
        ) : (
          <Text size="xs" c="dimmed">
            {language}
          </Text>
        )}
        <CopyButton value={code}>
          {({ copied, copy }) => (
            <Tooltip label={copied ? "Nusxalandi" : "Nusxalash"}>
              <ActionIcon variant="subtle" color="gray" aria-label={`Nusxalash: ${label}`} onClick={copy}>
                {copied ? <CheckIcon size={16} /> : <CopyIcon size={16} />}
              </ActionIcon>
            </Tooltip>
          )}
        </CopyButton>
      </Group>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls sideways, also from the keyboard */}
      <pre className={classes.code} tabIndex={0}>
        <code>{code}</code>
      </pre>
    </Paper>
  );
}
