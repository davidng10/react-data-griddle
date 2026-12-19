import type { EditStatus } from "../core/types";

/** What the grid hands its built-in editors: the draft, its state, and how to finish. */
export interface DefaultEditorApi {
  draft: unknown;
  setDraft: (next: unknown) => void;
  commit: () => void;
  cancel: () => void;
  status: EditStatus;
  error?: unknown;
}
