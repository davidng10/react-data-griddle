// Dependency-free text editor. It renders transparently inside the grid-owned editor host; pending
// and failed asynchronous commits are displayed by `PendingOverlay`.

import { useId, useRef } from "react";

import { EDITOR_THEME_CHANGE } from "../internal/theme";
import { useIsomorphicLayoutEffect as useLayoutEffect } from "../internal/use-isomorphic-layout-effect";

import type { KeyboardEvent } from "react";
import type { DefaultEditorApi } from "./default-editor-api";

/** Auto-growing text editor with spreadsheet-style Enter, Tab, and Escape behavior. */
export function FloatingTextEditor(props: {
  label: string;
  api: DefaultEditorApi;
  width: number;
  rowHeight: number;
  onEnter: () => void;
  onTab: (backward: boolean) => void;
  onEscape: () => void;
}) {
  const { api, width, rowHeight } = props;
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const errorId = useId();
  const value = api.draft == null ? "" : String(api.draft);
  // A rejected `validate` on an explicit save (Enter/Tab) leaves the editor open in `error`.
  const hasError = api.status === "error";

  // Focus + select-all on open, so typing replaces the existing value (spreadsheet behavior).
  useLayoutEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    // The portal owns viewport placement; avoid native focus scrolling/zooming.
    ta.focus({ preventScroll: true });
    ta.select();
  }, []);

  // Auto-resize: grow the textarea to fit its content, never below one row's wall rectangle minus
  // the frame's two 1px borders.
  useLayoutEffect(() => {
    const ta = ref.current;
    if (!ta) return;
    const resize = () => {
      ta.style.height = "auto";
      ta.style.height = `${Math.max(rowHeight - 1, ta.scrollHeight)}px`;
    };
    resize();
    const host = ta.closest(".dgr-editor-host");
    host?.addEventListener(EDITOR_THEME_CHANGE, resize);
    return () => host?.removeEventListener(EDITOR_THEME_CHANGE, resize);
  }, [value, rowHeight, width]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      props.onEnter();
    } else if (e.key === "Tab") {
      e.preventDefault();
      props.onTab(e.shiftKey);
    } else if (e.key === "Escape") {
      e.preventDefault();
      props.onEscape();
    }
    // Shift+Enter falls through → a newline (the textarea grows).
  };

  // Bare textarea — transparent and always borderless: it FILLS the grid-owned host panel, whose
  // single frame changes from blue to red on a validation error. The message becomes a quiet footer
  // in that panel; both states clear once the user types (`error` → `editing`).
  return (
    <>
      <textarea
        className="dgr-editor-input"
        aria-label={props.label}
        ref={ref}
        value={value}
        rows={1}
        spellCheck={false}
        aria-invalid={hasError || undefined}
        aria-describedby={hasError ? errorId : undefined}
        onChange={(e) => api.setDraft(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {hasError && api.error != null && (
        <div className="dgr-editor-error" id={errorId} role="alert">
          {String(api.error)}
        </div>
      )}
    </>
  );
}
