import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import { Typography } from "@mantine/core";
import remarkGfm from "remark-gfm";

import classes from "./markdown.module.scss";

const PLUGINS = [remarkGfm];

const COMPONENTS: Components = {
  a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
  // Not loaded: the address comes from the model, and requesting it could carry the conversation to a foreign server
  img: ({ alt }) => alt,
  table: ({ node: _, ...props }) => (
    <div className={classes.scroll}>
      <table {...props} />
    </div>
  )
};

/** Text written by a model, tables and task lists included. HTML inside it is shown as text, never run. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <Typography className={classes.root}>
      <ReactMarkdown remarkPlugins={PLUGINS} components={COMPONENTS}>
        {text}
      </ReactMarkdown>
    </Typography>
  );
});
