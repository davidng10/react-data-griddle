import { createContext } from "react";

/** The control bar's element for view-specific controls. Views portal into it. */
export const ControlSlotContext = createContext<HTMLElement | null>(null);
