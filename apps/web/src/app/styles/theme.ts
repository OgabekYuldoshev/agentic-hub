import {
  ActionIcon,
  Button,
  type CSSVariablesResolver,
  createTheme,
  darken,
  type MantineColorsTuple,
  type MantineThemeColors,
  rgba
} from "@mantine/core";

/** Page canvas behind cards and content (see `cssVariablesResolver`). */
const APP_BACKGROUND = "var(--app-background)";

/** Brand emerald: calm, high contrast on white and on dark surfaces. */
const brand: MantineColorsTuple = [
  "#ecfdf5",
  "#d1fae5",
  "#a7f3d0",
  "#6ee7b7",
  "#34d399",
  "#10b981",
  "#047857",
  "#065f46",
  "#064e3b",
  "#022c22"
];

/** Slate: neutral text, borders and light surfaces. */
const gray: MantineColorsTuple = [
  "#f8fafc",
  "#f1f5f9",
  "#e2e8f0",
  "#cbd5e1",
  "#94a3b8",
  "#64748b",
  "#475569",
  "#334155",
  "#1e293b",
  "#0f172a"
];

/**
 * Dark scheme surfaces, neutral (zinc) instead of Mantine's bluish default.
 * 0 text · 2 dimmed · 4 borders · 5–6 hover/raised · 7 body/cards · 8 page canvas.
 */
const dark: MantineColorsTuple = [
  "#e4e4e7",
  "#c8c8ce",
  "#a1a1aa",
  "#71717a",
  "#3f3f46",
  "#34343a",
  "#27272a",
  "#1c1c1f",
  "#141416",
  "#0e0e10"
];

/** Colors whose filled buttons are painted as the light variant: gray is the secondary action, red the dangerous one. */
const TINTED = ["gray", "red"];

/** Filled is the default variant, so a missing `variant` counts too. */
const tintOf = ({ variant, color }: { variant?: string; color?: string }) =>
  (variant === undefined || variant === "filled") && color !== undefined && TINTED.includes(color)
    ? {
        bg: `var(--mantine-color-${color}-light)`,
        hover: `var(--mantine-color-${color}-light-hover)`,
        color: `var(--mantine-color-${color}-light-color)`
      }
    : null;

// https://mantine.dev/theming/theme-object/
const theme = createTheme({
  primaryColor: "brand",
  // 6 in both schemes: white text on filled buttons stays above WCAG AA (5.5:1)
  primaryShade: { light: 6, dark: 6 },
  colors: { brand, gray, dark },
  autoContrast: true,
  white: "#fff",
  black: "#0f172a",
  defaultGradient: { from: "brand.6", to: "teal.6", deg: 45 },
  fontFamily:
    "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif, Apple Color Emoji, Segoe UI Emoji",
  fontFamilyMonospace: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace",
  headings: {
    fontFamily:
      "Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif, Apple Color Emoji, Segoe UI Emoji",
    fontWeight: "600"
  },
  scale: 1,
  defaultRadius: "md",
  focusRing: "auto",
  cursorType: "pointer",
  respectReducedMotion: true,
  shadows: {
    xs: "0 1px 2px rgba(15, 23, 42, 0.06)",
    sm: "0 1px 3px rgba(15, 23, 42, 0.08), 0 1px 2px rgba(15, 23, 42, 0.04)",
    md: "0 4px 12px rgba(15, 23, 42, 0.08), 0 2px 4px rgba(15, 23, 42, 0.04)",
    lg: "0 12px 24px rgba(15, 23, 42, 0.1), 0 4px 8px rgba(15, 23, 42, 0.05)",
    xl: "0 24px 48px rgba(15, 23, 42, 0.14)"
  },
  components: {
    Card: { defaultProps: { withBorder: true, radius: "md" } },
    Paper: { defaultProps: { withBorder: true, radius: "md" } },
    Badge: { defaultProps: { radius: "sm" } },
    // Buttons are filled; a gray one is the secondary action (cancel, back, row menus) and a red one the dangerous
    // action (delete, cancel a meeting), so both stay a soft tint
    Button: Button.extend({
      vars: (_theme, props) => {
        const tint = tintOf(props);
        return {
          root: tint ? { "--button-bg": tint.bg, "--button-hover": tint.hover, "--button-color": tint.color } : {}
        };
      }
    }),
    ActionIcon: ActionIcon.extend({
      vars: (_theme, props) => {
        const tint = tintOf(props);
        return { root: tint ? { "--ai-bg": tint.bg, "--ai-hover": tint.hover, "--ai-color": tint.color } : {} };
      }
    }),
    Tooltip: { defaultProps: { withArrow: true, openDelay: 300 } },
    // Pills everywhere: the active tab is a filled button, clear on the canvas, on cards and over a project's background
    // picture, where a thin underline got lost
    Tabs: { defaultProps: { variant: "pills", radius: "md" } },
    // Mantine paints the track gray-1 / dark-8: exactly the page canvas, so on a page the control had no visible
    // edge. One step darker and outlined, it reads as one control on the canvas, on white cards and in drawers
    SegmentedControl: {
      styles: {
        root: {
          backgroundColor: "light-dark(var(--mantine-color-gray-2), var(--mantine-color-dark-6))",
          border: "1px solid var(--mantine-color-default-border)"
        }
      }
    },
    Menu: { defaultProps: { shadow: "md", radius: "md" } },
    Popover: { defaultProps: { shadow: "md", radius: "md" } },
    Drawer: {
      defaultProps: { overlayProps: { backgroundOpacity: 0.35, blur: 2 } },
      styles: {
        header: { borderBottom: "1px solid var(--mantine-color-default-border)" },
        title: { fontWeight: 600, fontSize: "var(--mantine-font-size-lg)" },
        // Mantine drops the body's top padding under a header; the border needs the gap back
        body: { paddingTop: "var(--mb-padding, var(--mantine-spacing-md))" }
      }
    },
    Modal: { defaultProps: { centered: true, radius: "md", overlayProps: { backgroundOpacity: 0.35, blur: 2 } } },
    Notification: { defaultProps: { radius: "md", withBorder: true } },
    // Hints go under the input: inputs side by side in a grid stay on one line whatever their hint's length
    InputWrapper: { defaultProps: { inputWrapperOrder: ["label", "input", "description", "error"] } }
  }
});

type ColorName = keyof MantineThemeColors;

/**
 * Mantine 9's dark `light` variant is an opaque near-black tint (`darken(color[9], 0.5)`), so light buttons,
 * badges and alerts turn black in dark mode. Here every color gets a translucent tint with a readable text
 * color in both schemes; gray, used for neutral actions, gets a subtle white/slate tint instead.
 */
/** Text on a light-variant tint in the light scheme, at least WCAG AA (4.5:1). */
function lightTextColor(name: ColorName, shades: MantineColorsTuple): string {
  if (name === "gray") return shades[8];
  if (name === "brand") return shades[7];
  // Mantine's stock palettes (orange, yellow, teal...) are too bright even at 9
  return darken(shades[9], 0.15);
}

function lightVariantVariables(colors: MantineThemeColors, scheme: "light" | "dark") {
  const variables: Record<string, string> = {};
  for (const [name, shades] of Object.entries(colors) as [ColorName, MantineColorsTuple][]) {
    if (name === "dark") continue;
    const neutral = name === "gray";
    if (scheme === "dark") {
      variables[`--mantine-color-${name}-light`] = neutral ? rgba("#ffffff", 0.06) : rgba(shades[5], 0.16);
      variables[`--mantine-color-${name}-light-hover`] = neutral ? rgba("#ffffff", 0.1) : rgba(shades[5], 0.24);
      variables[`--mantine-color-${name}-light-color`] = neutral ? colors.dark[0] : shades[3];
    } else {
      variables[`--mantine-color-${name}-light`] = neutral ? shades[1] : shades[0];
      variables[`--mantine-color-${name}-light-hover`] = neutral ? shades[2] : shades[1];
      variables[`--mantine-color-${name}-light-color`] = lightTextColor(name, shades);
    }
  }
  return variables;
}

/** Passed to `MantineProvider`; merged over Mantine's defaults. */
const cssVariablesResolver: CSSVariablesResolver = ({ colors }) => ({
  variables: {},
  light: {
    // Canvas one step darker than white cards, so cards and grouped sections stand out from the page
    "--app-background": gray[1],
    // Grouping surface (sprint sections, board columns) between the canvas and white cards
    "--app-surface-subtle": gray[0],
    "--app-border-strong": gray[4],
    "--mantine-color-body": "#ffffff",
    // Between slate 200 and 300: visible on white and on the canvas without looking heavy
    "--mantine-color-default-border": "#d6dde6",
    ...lightVariantVariables(colors, "light")
  },
  dark: {
    "--app-background": dark[8],
    "--app-surface-subtle": dark[7],
    "--app-border-strong": dark[3],
    "--mantine-color-body": dark[7],
    "--mantine-color-default-border": dark[4],
    "--mantine-color-dimmed": dark[2],
    // Mantine's disabled background is dark 6, the same as cards: a disabled button there would lose its shape
    "--mantine-color-disabled": dark[5],
    "--mantine-color-disabled-color": "#8f8f99",
    "--mantine-color-disabled-border": dark[4],
    ...lightVariantVariables(colors, "dark")
  }
});

export { APP_BACKGROUND, cssVariablesResolver, theme };
