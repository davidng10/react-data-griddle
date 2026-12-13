export const LAYOUT_IDS = [
  "full",
  "flex",
  "fixed",
  "resizable",
  "unsized",
] as const;

export type LayoutId = (typeof LAYOUT_IDS)[number];

export type SandboxState = {
  /** `playground`, or `example:<path under apps/docs/examples, no extension>`. */
  view: string;
  layout: LayoutId;
};

export const DEFAULT_STATE: SandboxState = {
  view: "playground",
  layout: "full",
};

/** Each field falls back to its default on its own, so stale links still open. */
export function parseState(
  search: string,
  knownViews: readonly string[]
): SandboxState {
  const params = new URLSearchParams(search);
  const view = params.get("view");
  const layout = params.get("layout");
  return {
    view:
      view !== null && knownViews.includes(view) ? view : DEFAULT_STATE.view,
    layout: LAYOUT_IDS.find((id) => id === layout) ?? DEFAULT_STATE.layout,
  };
}

export function serializeState({ view, layout }: SandboxState): string {
  return `?${new URLSearchParams({ view, layout })}`;
}
