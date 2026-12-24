import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";

/**
 * Which side drawer is open, and for which record, kept in the URL (`?drawer=edit&id=…`): it survives a reload, can be
 * linked to, and the browser's Back button closes it.
 */
export function useDrawerState<const T extends string>(names: readonly T[]) {
  const [{ drawer, id }, setState] = useQueryStates(
    { drawer: parseAsStringLiteral(names), id: parseAsString },
    { history: "push" }
  );

  return {
    drawer,
    id,
    open: (name: T, recordId?: string) => void setState({ drawer: name, id: recordId ?? null }),
    close: () => void setState({ drawer: null, id: null }, { history: "replace" })
  };
}
