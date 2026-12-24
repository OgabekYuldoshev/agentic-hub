import { KNOWLEDGE_QUERY_MAX } from "@adliya/contracts";
import { SegmentedControl } from "@mantine/core";
import { parseAsStringLiteral, useQueryState } from "nuqs";

import type { useListSearch } from "@/shared/lib";
import { SearchInput } from "@/shared/ui/search-input";

const PLAIN_SEARCH_MAX = 100;

/** Plain: the very letters. By meaning: what an agent would find for a question. */
const MODES = ["name", "meaning"] as const;
type Mode = (typeof MODES)[number];
const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: "name", label: "Oddiy" },
  { value: "meaning", label: "Mazmun bo'yicha" }
];

export function useSearchMode() {
  const [mode, setMode] = useQueryState("mode", parseAsStringLiteral(MODES).withDefault("name"));
  return { byMeaning: mode === "meaning", setMode };
}

interface SearchModesProps {
  mode: ReturnType<typeof useSearchMode>;
  list: Pick<ReturnType<typeof useListSearch>, "state" | "setSearch">;
  /** What the plain search looks at */
  placeholder: string;
}

/** The kind of search and its field. */
export function SearchModes({ mode: { byMeaning, setMode }, list, placeholder }: SearchModesProps) {
  const changeMode = (next: Mode) => {
    void setMode(next);
    // A question may be longer than the plain search takes
    if (next === "name") list.setSearch(list.state.search?.slice(0, PLAIN_SEARCH_MAX) ?? null);
  };

  return (
    <>
      <SegmentedControl
        aria-label="Qidiruv turi"
        data={MODE_OPTIONS}
        value={byMeaning ? "meaning" : "name"}
        onChange={(value) => changeMode(value as Mode)}
      />
      <SearchInput
        value={list.state.search}
        onChange={list.setSearch}
        placeholder={byMeaning ? "Masalan, nikoh yoshi necha yosh?" : placeholder}
        maxLength={byMeaning ? KNOWLEDGE_QUERY_MAX : PLAIN_SEARCH_MAX}
        // Every search by meaning is work for the embedding model
        delay={byMeaning ? 700 : undefined}
        w={{ base: "100%", sm: byMeaning ? 420 : 260 }}
        aria-label="Qidirish"
      />
    </>
  );
}
