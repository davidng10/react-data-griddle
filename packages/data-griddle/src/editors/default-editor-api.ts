import type { EditStatus } from "../core/types";

export interface DefaultEditorApi {
  draft: unknown;
  setDraft: (next: unknown) => void;
  commit: () => void;
  cancel: () => void;
  status: EditStatus;
  error?: unknown;
}
