import { Highlight, type HighlightProps } from "@mantine/core";

/** The server finds oʻ by any apostrophe, so each way to write it is marked. */
const spellings = (search: string) => [..."'ʻʼ‘’`´"].map((apostrophe) => search.replace(/['ʻʼ‘’`´]/g, apostrophe));

interface MarkedTextProps extends Omit<HighlightProps, "children" | "highlight"> {
  children: string;
  /** What to mark; nothing when null */
  search?: string | null;
  /** Only the first two lines */
  short?: boolean;
}

/** A text of a document, with its own line breaks. */
export function MarkedText({ children, search = null, short = false, ...props }: MarkedTextProps) {
  return (
    <Highlight
      size="sm"
      highlight={search ? spellings(search) : []}
      lineClamp={short ? 2 : undefined}
      style={{ whiteSpace: "pre-wrap", overflowWrap: "break-word" }}
      {...props}
    >
      {children}
    </Highlight>
  );
}
