export const LAYOUT_IDS = [
  "full",
  "flex",
  "fixed",
  "resizable",
  "unsized",
] as const;

export type LayoutId = (typeof LAYOUT_IDS)[number];

export const THEMES = ["light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

export function parseLayout(search: string): LayoutId {
  const layout = new URLSearchParams(search).get("layout");
  return LAYOUT_IDS.find((id) => id === layout) ?? "full";
}

export function parseTheme(search: string): Theme {
  const theme = new URLSearchParams(search).get("theme");
  return THEMES.find((id) => id === theme) ?? "light";
}

export function serializeUrlState(state: {
  layout: LayoutId;
  theme: Theme;
}): string {
  return `?${new URLSearchParams(state)}`;
}
