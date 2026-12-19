// Dependency-free select editor. It renders transparently inside the grid-owned editor host; pending
// and failed asynchronous commits are displayed by `PendingOverlay`.

import { useId, useRef } from "react";

import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { SelectOption } from "../core/types";
import type { DefaultEditorApi } from "./default-editor-api";

/**
 * The default editor for `type: 'select'` columns — a bare native `<select>` (zero-dep, no
 * expand). Picking an option commits immediately; Escape cancels. The browser's arrow is hidden;
 * the grid draws a quiet chevron that ignores the pointer, so a press on it still opens the list.
 */
export function NativeSelectEditor(props: {
  label: string;
  api: DefaultEditorApi;
  options: SelectOption[];
  onEscape: () => void;
}) {
  const { api, options } = props;
  const ref = useRef<HTMLSelectElement | null>(null);
  useLayoutEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  const errorId = useId();
  const value = api.draft == null ? "" : String(api.draft);
  // Borderless/transparent — fills the grid-owned host panel.
  return (
    <>
      <div className="dgr-editor-select">
        <select
          className="dgr-editor-input"
          aria-label={props.label}
          aria-invalid={api.status === "error" || undefined}
          aria-describedby={api.status === "error" ? errorId : undefined}
          ref={ref}
          value={value}
          onChange={(e) => {
            api.setDraft(e.target.value);
            api.commit();
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Escape") {
              e.preventDefault();
              props.onEscape();
            }
          }}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <svg
          className="dgr-editor-chevron"
          viewBox="0 0 16 16"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M4 6l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {api.status === "error" && (
        <div role="alert" className="dgr-editor-error" id={errorId}>
          {String(api.error)}
        </div>
      )}
    </>
  );
}
