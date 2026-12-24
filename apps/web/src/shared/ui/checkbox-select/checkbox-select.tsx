import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import {
  Button,
  Center,
  Checkbox,
  CloseButton,
  Combobox,
  Group,
  Input,
  InputBase,
  type InputBaseProps,
  Loader,
  ScrollArea,
  Text,
  useCombobox
} from "@mantine/core";

import classes from "./checkbox-select.module.scss";

/** Icons shown beside the summary; the rest are counted by it. */
const SHOWN_ICONS = 3;
/** A filter is narrow: its list keeps a readable width of its own */
const FILTER_DROPDOWN_WIDTH = 320;

/** The rest of a list that comes page by page. */
interface MoreOptions {
  load: () => void;
  /** A page (or a new search) is on its way */
  loading: boolean;
  /** The last page did not load: it is asked for again only by a click */
  failed: boolean;
}

/** The end of the loaded options: asks for the next page once it is scrolled near. */
function LoadMore({ load, loading, failed, viewport }: MoreOptions & { viewport: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  // Observed anew after every page: a page too short to push the end out of sight is followed by the next one
  useEffect(() => {
    if (!ref.current || loading || failed) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadRef.current();
      },
      { root: viewport.current, rootMargin: "0px 0px 120px" }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [loading, failed, viewport]);

  return (
    <Center ref={ref} py="xs">
      {failed && !loading ? (
        <Button size="compact-xs" variant="subtle" onClick={load}>
          Yuklanmadi. Qayta urinish
        </Button>
      ) : (
        <Loader size="xs" />
      )}
    </Center>
  );
}

export interface CheckboxSelectOption<T extends string | number> {
  value: T;
  label: string;
  /** A second, dimmed line in the list */
  hint?: string;
  icon?: ReactNode;
}

export interface CheckboxSelectProps<T extends string | number>
  extends Pick<InputBaseProps, "description" | "disabled" | "error" | "label" | "required" | "size" | "w"> {
  options: CheckboxSelectOption<T>[];
  value: T[];
  onChange: (value: T[]) => void;
  placeholder?: string;
  /** What the control says when two or more are chosen; none: their names, cut to one line */
  summary?: (count: number) => string;
  /** Adds a search field to the list */
  searchable?: boolean;
  /** The caller searches (on the server): `options` are shown as they are */
  onSearchChange?: (search: string) => void;
  /** There are options not loaded yet: the next page is asked for near the end of the list */
  more?: MoreOptions;
  nothingFoundMessage?: string;
  "aria-label"?: string;
  "data-autofocus"?: boolean;
}

/**
 * The app's multi select, for filters and forms alike: a list with checkboxes in a control that keeps the height of a
 * single select, the choices summed up rather than listed as pills.
 */
export function CheckboxSelect<T extends string | number>({
  options,
  value,
  onChange,
  placeholder,
  summary,
  searchable = false,
  onSearchChange,
  more,
  nothingFoundMessage = "Topilmadi",
  required,
  disabled,
  label,
  "aria-label": ariaLabel,
  ...inputProps
}: CheckboxSelectProps<T>) {
  const [search, setSearch] = useState("");
  const viewport = useRef<HTMLDivElement>(null);
  const changeSearch = (next: string) => {
    setSearch(next);
    onSearchChange?.(next);
  };
  const combobox = useCombobox({
    onDropdownOpen: () => {
      if (searchable) combobox.focusSearchInput();
    },
    onDropdownClose: () => {
      combobox.resetSelectedOption();
      changeSearch("");
    }
  });

  const name = ariaLabel ?? (typeof label === "string" ? label : "Tanlov");
  const chosen = options.filter((option) => value.includes(option.value));
  const query = onSearchChange ? "" : search.trim().toLowerCase();
  const found = query
    ? options.filter((option) => `${option.label} ${option.hint ?? ""}`.toLowerCase().includes(query))
    : options;
  const clearable = value.length > 0 && !disabled;

  // One value names itself; several are summed up. A value whose option has not loaded can only be counted
  const summed = () => {
    if (value.length === 1 && chosen[0]) return chosen[0].label;
    if (summary) return summary(value.length);
    return chosen.length === value.length
      ? chosen.map((option) => option.label).join(", ")
      : `${value.length} ta tanlangan`;
  };

  const toggle = (key: string) => {
    const option = options.find((candidate) => String(candidate.value) === key);
    if (!option) return;
    onChange(value.includes(option.value) ? value.filter((item) => item !== option.value) : [...value, option.value]);
  };

  return (
    <Combobox
      store={combobox}
      onOptionSubmit={toggle}
      width={summary ? FILTER_DROPDOWN_WIDTH : "target"}
      position="bottom-start"
      withinPortal
      shadow="md"
      disabled={disabled}
    >
      <Combobox.Target targetType="button">
        <InputBase
          {...inputProps}
          component="button"
          type="button"
          pointer
          label={label}
          withAsterisk={required}
          disabled={disabled}
          aria-label={ariaLabel}
          onClick={() => combobox.toggleDropdown()}
          rightSection={
            clearable ? (
              <CloseButton
                size="sm"
                aria-label={`${name}: tanlovni tozalash`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onChange([])}
              />
            ) : (
              <Combobox.Chevron />
            )
          }
          rightSectionPointerEvents={clearable ? "all" : "none"}
        >
          {value.length === 0 ? (
            <Input.Placeholder>{placeholder}</Input.Placeholder>
          ) : (
            <span className={classes.chosen}>
              {chosen.some((option) => option.icon) && (
                <span className={classes.icons}>
                  {chosen.slice(0, SHOWN_ICONS).map((option) => (
                    <span key={option.value} className={classes.icon}>
                      {option.icon}
                    </span>
                  ))}
                </span>
              )}
              <span className={classes.text}>{summed()}</span>
            </span>
          )}
        </InputBase>
      </Combobox.Target>
      {/* as wide as the control, but never so narrow that the labels break letter by letter */}
      <Combobox.Dropdown miw={220}>
        {searchable && (
          <Combobox.Search
            value={search}
            onChange={(event) => {
              changeSearch(event.currentTarget.value);
              combobox.updateSelectedOptionIndex();
            }}
            placeholder="Qidirish"
            aria-label={`${name}: qidirish`}
          />
        )}
        <Combobox.Options aria-multiselectable>
          <ScrollArea.Autosize mah={280} type="scroll" scrollbars="y" viewportRef={viewport}>
            {found.map((option) => {
              const selected = value.includes(option.value);
              return (
                <Combobox.Option
                  key={option.value}
                  value={String(option.value)}
                  active={selected}
                  aria-selected={selected}
                >
                  <Group gap="xs" wrap="nowrap">
                    <Checkbox size="xs" checked={selected} readOnly tabIndex={-1} aria-hidden />
                    {option.icon}
                    {/* A long name wraps: cut or scrolled sideways, names that differ at the end look alike */}
                    <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                      <Text size="sm">{option.label}</Text>
                      {option.hint && (
                        <Text size="xs" c="dimmed">
                          {option.hint}
                        </Text>
                      )}
                    </div>
                  </Group>
                </Combobox.Option>
              );
            })}
            {more && <LoadMore {...more} viewport={viewport} />}
            {found.length === 0 && !more && <Combobox.Empty>{nothingFoundMessage}</Combobox.Empty>}
          </ScrollArea.Autosize>
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
}
