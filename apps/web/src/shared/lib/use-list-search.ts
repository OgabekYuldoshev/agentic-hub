import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "@agentic-hub/contracts";
import { keepPreviousData } from "@tanstack/react-query";
import { createParser, parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";

export type Sort<F extends string> = `${F},${"asc" | "desc"}`;

/** Accepts `field,asc` and `field,desc` for the given fields only, so a hand-edited URL cannot break the request. */
function parseAsSort<F extends string>(fields: readonly F[]) {
  const allowed = fields.flatMap((field): Sort<F>[] => [`${field},asc`, `${field},desc`]);
  return parseAsStringLiteral(allowed);
}

const parseAsPage = createParser({
  parse: (text) => {
    const page = parseAsInteger.parse(text);
    return page !== null && page >= 1 ? page : null;
  },
  serialize: String
});

const parseAsSize = createParser({
  parse: (text) => {
    const size = parseAsInteger.parse(text);
    return size !== null && size >= 1 && size <= MAX_PAGE_SIZE ? size : null;
  },
  serialize: String
});

/** Page, size, sort and search of a list, kept in the URL. Changing anything but the page returns to the first one. */
export function useListSearch<const F extends string>(sortFields: readonly F[]) {
  const [state, setState] = useQueryStates({
    search: parseAsString,
    page: parseAsPage.withDefault(1),
    size: parseAsSize.withDefault(DEFAULT_PAGE_SIZE),
    sort: parseAsSort(sortFields)
  });

  return {
    state,
    params: {
      page: state.page,
      size: state.size,
      search: state.search ?? undefined,
      sort: (state.sort ?? undefined) as Sort<F> | undefined
    },
    setSearch: (search: string | null) => void setState({ search, page: null }),
    setPage: (page: number) => void setState({ page }),
    setSize: (size: number) => void setState({ size, page: null }),
    setSort: (sort: string | null) => void setState({ sort: sort as Sort<F> | null, page: null }),
    resetPage: () => void setState({ page: null })
  };
}

/** Keeps the shown rows while the next page loads. */
export const listQueryOptions = { placeholderData: keepPreviousData } as const;
