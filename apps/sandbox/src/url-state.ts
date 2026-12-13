export const LAYOUT_IDS = [
  "full",
  "flex",
  "fixed",
  "resizable",
  "unsized",
] as const;

export type LayoutId = (typeof LAYOUT_IDS)[number];

export function parseLayout(search: string): LayoutId {
  const layout = new URLSearchParams(search).get("layout");
  return LAYOUT_IDS.find((id) => id === layout) ?? "full";
}

export function serializeLayout(layout: LayoutId): string {
  return `?${new URLSearchParams({ layout })}`;
}
