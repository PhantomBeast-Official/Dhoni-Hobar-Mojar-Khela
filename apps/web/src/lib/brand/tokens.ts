/** “দেশি রঙ” colour tokens, kept in sync with globals.css @theme. */
export const COLORS = {
  bg: "#eef5f1",
  dots: "#cfe2d7",
  surface: "#ffffff",
  glass: "#ffffffc7",
  soft: "#f4f8f6",
  ink: "#10231b",
  muted: "#5d6f66",
  line: "#dbe7e0",
  green: "#006a4e",
  green2: "#00845f",
  greenDark: "#00523c",
  greenSoft: "#dff1e8",
  red: "#c62839",
  brandRed: "#e03a4f",
  redSoft: "#fdecee",
  amber: "#f2b233",
  amberSoft: "#fff4d6",
  cream: "#fff8ec",
  paper: "#f7ebd7",
  boardFrame: "#0b4a3a",
  danger: "#a31e2d",
  success: "#1b8a5a",
  lagoon: "#1f7a9c",
  plum: "#9b3f72",
  lime: "#5e7a1e",
} as const;

export type ColorToken = keyof typeof COLORS;

export const PROPERTY_GROUP_COLORS = {
  brown: "#8b5a2b",
  sky: "#7ec8e3",
  pink: "#e754a0",
  orange: "#f7931e",
  red: "#e53935",
  yellow: "#f9d71c",
  green: "#2e9e48",
  navy: "#1e3a8a",
} as const;

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").slice(0, 6);
  const value = Number.parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x contrast ratio between two hex colours. */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ContrastPair {
  label: string;
  foreground: ColorToken;
  background: ColorToken;
  min: number;
}

/** Pairs used for normal-size text. Each must reach at least 4.5:1. */
export const REQUIRED_TEXT_PAIRS: ContrastPair[] = [
  { label: "body ink on mint", foreground: "ink", background: "bg", min: 4.5 },
  { label: "ink on surface", foreground: "ink", background: "surface", min: 4.5 },
  { label: "ink on cream", foreground: "ink", background: "cream", min: 4.5 },
  { label: "muted on surface", foreground: "muted", background: "surface", min: 4.5 },
  { label: "muted on soft", foreground: "muted", background: "soft", min: 4.5 },
  { label: "white on green button", foreground: "surface", background: "green", min: 4.5 },
  { label: "white on red button", foreground: "surface", background: "red", min: 4.5 },
  { label: "white on danger", foreground: "surface", background: "danger", min: 4.5 },
  { label: "green link on surface", foreground: "green", background: "surface", min: 4.5 },
  { label: "green link on mint", foreground: "green", background: "bg", min: 4.5 },
  { label: "green text on green-soft", foreground: "green", background: "greenSoft", min: 4.5 },
  { label: "red text on surface", foreground: "red", background: "surface", min: 4.5 },
  { label: "red text on red-soft", foreground: "red", background: "redSoft", min: 4.5 },
  { label: "danger text on surface", foreground: "danger", background: "surface", min: 4.5 },
];

/** Large-shape-only colour. It is allowed on mint only for large text/shapes (>= 3:1). */
export const BRAND_RED_MIN = 3;
